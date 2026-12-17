import 'dotenv/config';
import { generateText } from 'ai';
import { google } from '@ai-sdk/google';

const SYSTEM = `You are a numismatics assistant for a coin collector's catalog.
Answer in plain text, no Markdown.
Keep answers to two or three sentences.
If you are not sure of a detail, say so instead of guessing.`;

async function main() {
  for (const temperature of [0, 1]) {
    for (const run of [1, 2]) {
      const { text } = await generateText({
        model: google('gemini-3.5-flash-lite'),
        system: SYSTEM,
        prompt: 'Describe a 1909-S VDB Lincoln Wheat cent.',
        temperature,
        maxOutputTokens: 600,
      });
      console.log(`--- temperature ${temperature}, run ${run} ---\n${text}\n`);
    }
  }
}

main().catch(console.error);
