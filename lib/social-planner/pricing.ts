const MODEL_TOKEN_RATES = new Map<string, { inputPerMillion: number; outputPerMillion: number }>([
  ["llama-3.3-70b-versatile", { inputPerMillion: 0.59, outputPerMillion: 0.79 }],
  ["openai/gpt-oss-120b", { inputPerMillion: 0.15, outputPerMillion: 0.6 }],
  ["qwen/qwen3.8-27b", { inputPerMillion: 0.2, outputPerMillion: 0.6 }],
  ["gpt-6.1-terra", { inputPerMillion: 0.25, outputPerMillion: 1.5 }],
  ["gpt-6-luna", { inputPerMillion: 0.1, outputPerMillion: 0.5 }],
  ["gpt-6-sol", { inputPerMillion: 2, outputPerMillion: 10 }],
  ["gpt-6.2-sol", { inputPerMillion: 2, outputPerMillion: 10 }],
  ["gpt-6.3-astra", { inputPerMillion: 3, outputPerMillion: 15 }],
  ["gpt-5-mini", { inputPerMillion: 0.25, outputPerMillion: 2 }],
  ["gpt-4.1-mini", { inputPerMillion: 0.4, outputPerMillion: 1.6 }],
  ["gemini-2.5-flash", { inputPerMillion: 0.3, outputPerMillion: 2.5 }],
]);

const MODEL_IMAGE_RATES = new Map<string, number>([
  ["gpt-image-2.6-sunburst", 0.08],
  ["gpt-image-2.5-sunburst", 0.08],
  ["gpt-image-2.6-flare", 0.08],
  ["gpt-image-1.5", 0.08],
  ["gpt-image-1", 0.167],
  ["gemini-2.5-flash-image", 0.039],
]);

const DEFAULT_TOKEN_RATE = { inputPerMillion: 1, outputPerMillion: 3 };
const DEFAULT_IMAGE_RATE = 0.04;

function roundCost(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function estimateTokenCostUsd(model: string, promptTokens: number, completionTokens: number): number {
  const rate = MODEL_TOKEN_RATES.get(model) ?? DEFAULT_TOKEN_RATE;
  const inputCost = (Math.max(0, promptTokens) / 1_000_000) * rate.inputPerMillion;
  const outputCost = (Math.max(0, completionTokens) / 1_000_000) * rate.outputPerMillion;
  return roundCost(inputCost + outputCost);
}

export function estimateImageCostUsd(model: string): number {
  return roundCost(MODEL_IMAGE_RATES.get(model) ?? DEFAULT_IMAGE_RATE);
}
