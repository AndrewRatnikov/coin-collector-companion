import 'dotenv/config';
import { generateText } from 'ai';
import { google } from '@ai-sdk/google';

async function main() {
  const { text } = await generateText({
    model: google('gemini-3.5-flash-lite'),
    prompt: 'Describe a 1909-S VDB Lincoln Wheat cent in two sentences.',
  });

  console.log(text);
}

main().catch(console.error);
