import 'dotenv/config';
import { generateText } from 'ai';
import { google } from '@ai-sdk/google';
import { costInUsd } from './costs.ts';

const model = google('gemini-3.5-flash-lite');
const prompt = 'Describe a 1909-S VDB Lincoln Wheat cent in two sentences.';

async function main() {
  for (const level of ['minimal', 'low'] as const) {
    const { usage } = await generateText({
      model,
      prompt,
      providerOptions: { google: { thinkingConfig: { thinkingLevel: level } } },
    });
    const thinking = usage.outputTokenDetails?.reasoningTokens ?? 0;

    console.log(
      `${level}: in ${usage.inputTokens}, out ${usage.outputTokens} (thinking ${thinking}), $${costInUsd(usage).toFixed(6)}`,
    );
  }
}

main().catch(console.error);
