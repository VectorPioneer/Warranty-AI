/**
 * Per-model price map + cost computation for the usage ledger.
 *
 * Prices are USD per MILLION tokens and are ILLUSTRATIVE — verify against
 * current Anthropic pricing before relying on the totals. Cost awareness is a
 * first-class concern for this client, so every triage call records its spend.
 */

export interface ModelPrice {
  /** USD per 1,000,000 input tokens. */
  input: number;
  /** USD per 1,000,000 output tokens. */
  output: number;
}

export const MODEL_PRICING: Record<string, ModelPrice> = {
  "claude-opus-4-8": { input: 15, output: 75 },
  "claude-sonnet-4-6": { input: 3, output: 15 },
  "claude-haiku-4-5": { input: 1, output: 5 },
};

/** Fallback when an unknown model id is configured. */
export const DEFAULT_PRICE: ModelPrice = { input: 3, output: 15 };

/**
 * Resolve a price for a model id, tolerating dated suffixes
 * (e.g. "claude-haiku-4-5-20251001" matches "claude-haiku-4-5").
 */
export function priceFor(model: string): ModelPrice {
  if (MODEL_PRICING[model]) return MODEL_PRICING[model]!;
  for (const key of Object.keys(MODEL_PRICING)) {
    if (model.startsWith(key)) return MODEL_PRICING[key]!;
  }
  return DEFAULT_PRICE;
}

/** Compute USD cost from token counts, rounded to 6 decimal places. */
export function computeCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const p = priceFor(model);
  const cost = (inputTokens / 1_000_000) * p.input + (outputTokens / 1_000_000) * p.output;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
