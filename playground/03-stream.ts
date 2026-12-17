import 'dotenv/config';
import { streamText } from 'ai';
import { google } from '@ai-sdk/google';

const model = google('gemini-3.5-flash-lite');
const prompt = 'Describe a 1909-S VDB Lincoln Wheat cent in two sentences.';

async function main() {
  const start = performance.now();
  let firstChunkMs: number | undefined;

  const result = streamText({
    model,
    prompt,
    providerOptions: { google: { thinkingConfig: { thinkingLevel: 'minimal' } } },
  });

  for await (const chunk of result.textStream) {
    if (firstChunkMs === undefined) firstChunkMs = performance.now() - start;
    process.stdout.write(chunk);
  }

  const totalMs = performance.now() - start;
  console.log(`\n\nfirst chunk: ${firstChunkMs?.toFixed(0)} ms, total: ${totalMs.toFixed(0)} ms`);
}

main().catch(console.error);
