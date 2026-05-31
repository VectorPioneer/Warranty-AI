import type { CorpusChunk } from "@/lib/corpus";

/** A corpus chunk returned by a retriever, with a normalized relevance score. */
export interface RetrievedChunk {
  chunk: CorpusChunk;
  /** Normalized relevance, 0–100 (100 = best match in this result set). */
  relevance: number;
  /** Raw retriever score, for debugging / ranking transparency. */
  score: number;
}

/**
 * The retrieval seam. Production can swap implementations (e.g. vector search)
 * without touching the route handler or the model layer — both depend only on
 * this interface.
 */
export interface Retriever {
  retrieve(query: string, k: number): Promise<RetrievedChunk[]>;
}
