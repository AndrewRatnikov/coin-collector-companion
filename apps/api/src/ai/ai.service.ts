import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { streamText } from 'ai';
import { createGoogleGenerativeAI, type GoogleGenerativeAIProvider } from '@ai-sdk/google';
import { PrismaService } from '../prisma/prisma.service';
import { CATALOG_COIN_SELECT } from '../catalog/catalog.service';
import { costInUsd } from './cost';

const MODEL = 'gemini-3.5-flash-lite';

const SYSTEM = `You are a numismatics assistant for a coin collector's catalog.
Answer in plain text, no Markdown.
Keep answers to two or three sentences.
If you are not sure of a detail, say so instead of guessing.
Don't give prices or values unless they are provided to you.`;

// The catalog facts the model may use. Only these go into the prompt: no ids, image URLs or
// timestamps, which cost tokens and add nothing to a description.
const FIELDS = [
  'name',
  'country',
  'denomination',
  'year',
  'mintMark',
  'variety',
  'material',
  'diameterMm',
  'weightG',
  'mintage',
  'isKeyDate',
] as const;

type CoinFacts = { [K in (typeof FIELDS)[number]]?: string | number | boolean | null };

/** One `field: value` line per known fact; empty strings ('' = none) and nulls are left out. */
export function coinDetails(coin: CoinFacts): string {
  return FIELDS.filter((f) => coin[f] !== null && coin[f] !== undefined && coin[f] !== '')
    .map((f) => `${f}: ${String(coin[f])}`)
    .join('\n');
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly google: GoogleGenerativeAIProvider;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.google = createGoogleGenerativeAI({
      apiKey: this.config.get<string>('GOOGLE_GENERATIVE_AI_API_KEY'),
    });
  }

  /**
   * Starts streaming a short description of an approved catalog coin. Throws NotFoundException
   * before any streaming starts when AI features are off or the coin isn't approved, so the
   * client gets a normal 404.
   */
  async describeCoin(id: string) {
    if (this.config.get<string>('AI_FEATURES_ENABLED') !== 'true') throw new NotFoundException();

    const coin = await this.prisma.coin.findFirst({
      where: { id, status: 'approved' },
      select: CATALOG_COIN_SELECT,
    });
    if (!coin) throw new NotFoundException();

    const start = Date.now();
    let firstChunkMs: number | undefined;

    return streamText({
      model: this.google(MODEL),
      system: SYSTEM,
      prompt: `Describe this coin:\n${coinDetails(coin)}`,
      temperature: 0,
      maxOutputTokens: 500,
      providerOptions: { google: { thinkingConfig: { thinkingLevel: 'minimal' } } },
      // Time to the first words, not to the first stream part: start/start-step parts arrive
      // within milliseconds, before the model has produced any text.
      onChunk: ({ chunk }) => {
        if (chunk.type === 'text-delta') firstChunkMs ??= Date.now() - start;
      },
      onFinish: ({ totalUsage: u }) => {
        this.logger.log(
          JSON.stringify({
            coinId: id,
            model: MODEL,
            in: u.inputTokens,
            out: u.outputTokens,
            reasoning: u.outputTokenDetails?.reasoningTokens ?? 0,
            costUsd: costInUsd(u).toFixed(6),
            firstChunkMs,
            totalMs: Date.now() - start,
          }),
        );
      },
      onError: ({ error }) => {
        this.logger.error(error);
      },
    });
  }
}
