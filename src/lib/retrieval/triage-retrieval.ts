import { CORPUS } from "@/lib/corpus";
import { getRetriever } from "./index";
import type { RetrievedChunk } from "./types";

/**
 * Triage-specific retrieval composition.
 *
 * `KeywordRetriever` is a faithful TF-IDF port, but TF-IDF alone is brittle for
 * WARRANTY grounding: whether the coverage-period / exclusions policy reaches the
 * model depends on the customer happening to use words like "warranty" or "year".
 * A plainly-worded fault report ("igniter clicks but won't light, owned 14 months")
 * can drop the policy entirely — and without the source that states the coverage
 * period, the model is forced to either invent a duration (violates grounding) or
 * punt to "Needs review" (wrong for e.g. ignition@14 months).
 *
 * So for any message that could be a warranty / defect matter, we GUARANTEE the
 * governing warranty policy is in the source set — independent of phrasing. The
 * underlying `Retriever` interface is untouched; production (VectorRetriever) gets
 * the same guarantee for free.
 */

/** Warranty / defect / ownership language → this message may be a warranty matter. */
const WARRANTY_TRIGGER =
  /(warrant|cover|claim|guarantee|refund|replace|year|month|owned|own it|bought|purchas|defect|faulty|fault|broke|broken|crack|rust|corros|perforat|hole|leak|dead|fail|wont|won'?t|not work|stopped|under)/i;

/**
 * The governing warranty policy chunks: coverage periods (14), exclusions (15),
 * how to claim (16), and the statutory consumer-guarantees note (17). 17 is
 * essential — it is the ONLY source that grounds the consumerLawConsideration
 * flag, and it does not lexically surface for a plainly-worded lapsed-major
 * failure, so it must be guaranteed alongside the rest.
 */
const WARRANTY_POLICY_IDS = [14, 15, 16, 17];

/**
 * Retrieve grounding sources for a triage. Returns the top-k lexical matches, plus
 * — for possible warranty/defect matters — any missing warranty policy chunks so a
 * coverage determination is always grounded in a real source.
 */
export async function retrieveForTriage(message: string, k: number): Promise<RetrievedChunk[]> {
  const retriever = getRetriever();

  // Rank the whole corpus once so we can both take the top-k and look up the
  // (message-relative) relevance of any policy chunk we need to guarantee.
  const ranked = await retriever.retrieve(message, Math.max(k, CORPUS.length));
  const base = ranked.slice(0, k);

  if (!WARRANTY_TRIGGER.test(message)) return base;

  const present = new Set(base.map((r) => r.chunk.id));
  const relById = new Map(ranked.map((r) => [r.chunk.id, r.relevance]));

  const appended: RetrievedChunk[] = WARRANTY_POLICY_IDS.filter((id) => !present.has(id)).flatMap(
    (id) => {
      const chunk = CORPUS.find((c) => c.id === id);
      if (!chunk) return [];
      // Honest, message-relative relevance (floor of 8, matching the retriever).
      return [{ chunk, relevance: relById.get(id) ?? 8, score: 0 }];
    },
  );

  return [...base, ...appended];
}

/**
 * Retrieve grounding sources for a PARTS lookup. Returns top-k lexical matches,
 * plus a guarantee that the parts-catalogue chunk(s) for any referenced product
 * are included — so the model can ground SKUs in a real source rather than guess.
 */
export async function retrieveForParts(
  description: string,
  product: string | undefined,
  k: number,
): Promise<RetrievedChunk[]> {
  const retriever = getRetriever();
  const query = `${product ?? ""} ${description}`.trim();
  const ranked = await retriever.retrieve(query, Math.max(k, CORPUS.length));
  const base = ranked.slice(0, k);

  const present = new Set(base.map((r) => r.chunk.id));
  const relById = new Map(ranked.map((r) => [r.chunk.id, r.relevance]));
  const referencedProducts = new Set(base.map((r) => r.chunk.product));
  const hint = query.toLowerCase();

  const appended: RetrievedChunk[] = CORPUS.filter((c) => {
    if (c.type !== "parts" || present.has(c.id)) return false;
    const firstWord = c.product.toLowerCase().split(" ")[0]!;
    return referencedProducts.has(c.product) || hint.includes(firstWord);
  }).map((chunk) => ({ chunk, relevance: relById.get(chunk.id) ?? 8, score: 0 }));

  return [...base, ...appended];
}
