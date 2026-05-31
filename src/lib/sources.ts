import type { RetrievedChunk } from "@/lib/retrieval";
import { TYPE_LABEL } from "@/lib/corpus";
import type { TriageSource } from "@/lib/triage-types";

/** Flatten retrieved chunks into the numbered source shape used by the API + UI. */
export function toTriageSources(retrieved: RetrievedChunk[]): TriageSource[] {
  return retrieved.map((r, i) => ({
    number: i + 1,
    product: r.chunk.product,
    type: TYPE_LABEL[r.chunk.type],
    page: r.chunk.page,
    title: r.chunk.title,
    text: r.chunk.text,
    relevance: r.relevance,
  }));
}

/** The product a result is primarily about — the first non-generic source. */
export function primaryProduct(sources: TriageSource[]): string {
  const named = sources.find((s) => s.product !== "All products" && s.product !== "Unknown");
  return named?.product ?? sources[0]?.product ?? "Unknown";
}

// SKU shape, e.g. CF-DEF, BT-4S, FT-200, IG-AA, R-29, CK-NG.
const SKU_RE = /[A-Z][A-Z0-9]*-[A-Z0-9]+/g;

/**
 * Extract the set of whole part SKUs that literally appear in the given text
 * (uppercased). Used to ground the parts finder by EXACT membership, so a
 * truncated/partial SKU (e.g. "BT-4" for "BT-4S") or a stray word can't pass as
 * a grounded part the way a naive substring check would.
 */
export function extractSkus(text: string): Set<string> {
  return new Set(text.toUpperCase().match(SKU_RE) ?? []);
}
