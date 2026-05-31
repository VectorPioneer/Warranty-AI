import { KeywordRetriever } from "./keyword-retriever";
import type { Retriever } from "./types";

export type { Retriever, RetrievedChunk } from "./types";
export { KeywordRetriever } from "./keyword-retriever";
export { VectorRetriever } from "./vector-retriever";
// `retrieveForTriage` is imported directly from "./triage-retrieval" to keep a
// one-way dependency (triage-retrieval → index) and avoid a circular import.

/**
 * The single place the rest of the app obtains a retriever. Swap the
 * implementation here (e.g. `new VectorRetriever()`) to move to production
 * retrieval — callers depend only on the {@link Retriever} interface.
 */
const defaultRetriever: Retriever = new KeywordRetriever();

export function getRetriever(): Retriever {
  return defaultRetriever;
}
