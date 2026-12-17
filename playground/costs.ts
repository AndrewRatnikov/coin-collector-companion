const INPUT_PER_TOKEN = 0.3 / 1000000;
const OUTPUT_PER_TOKEN = 2.5 / 1000000;

export function costInUsd(usage: { inputTokens?: number; outputTokens?: number }) {
  return (usage.inputTokens ?? 0) * INPUT_PER_TOKEN + (usage.outputTokens ?? 0) * OUTPUT_PER_TOKEN;
}
