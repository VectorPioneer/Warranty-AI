import type { Retriever, RetrievedChunk } from "./types";

/**
 * VectorRetriever — PRODUCTION RETRIEVAL PLUGS IN HERE.  ⚠️ Stub only.
 *
 * This PoC ships with {@link KeywordRetriever} (TF-IDF, zero infrastructure).
 * For production, swap in semantic / hybrid retrieval by implementing the same
 * `Retriever` interface — nothing else in the app changes (the route handler and
 * model layer depend only on the interface, see src/lib/retrieval/index.ts).
 *
 * Reference implementation sketch (pgvector + embeddings):
 *
 *   1. INGEST  — chunk the full manual / diagram / email archive, embed each
 *      chunk with an embedding model (e.g. Voyage `voyage-3`, or OpenAI
 *      `text-embedding-3-large`), and store `(chunk_text, metadata, embedding
 *      vector(1024))` in Postgres with the `pgvector` extension enabled:
 *
 *        CREATE EXTENSION IF NOT EXISTS vector;
 *        CREATE TABLE doc_chunks (
 *          id          bigserial PRIMARY KEY,
 *          product     text,
 *          type        text,
 *          page        int,
 *          title       text,
 *          text        text,
 *          embedding   vector(1024)
 *        );
 *        CREATE INDEX ON doc_chunks USING hnsw (embedding vector_cosine_ops);
 *
 *   2. RETRIEVE — embed the query with the SAME model, then run an ANN search
 *      (optionally hybrid: combine the cosine distance with a keyword/BM25
 *      score for the best of both), and normalize the distances to 0–100 to
 *      match {@link RetrievedChunk.relevance}:
 *
 *        SELECT product, type, page, title, text,
 *               1 - (embedding <=> $queryEmbedding) AS similarity
 *        FROM doc_chunks
 *        ORDER BY embedding <=> $queryEmbedding
 *        LIMIT $k;
 *
 *   3. RETURN — map rows to RetrievedChunk[] and hand them to the same triage
 *      pipeline used today. No changes downstream.
 *
 * Do NOT enable this in the PoC — there is no vector DB or embedding API here.
 */
export class VectorRetriever implements Retriever {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  retrieve(_query: string, _k: number): Promise<RetrievedChunk[]> {
    throw new Error(
      "VectorRetriever is a Phase-2 stub. This PoC uses KeywordRetriever (TF-IDF). " +
        "See src/lib/retrieval/vector-retriever.ts for the pgvector + embeddings plan.",
    );
  }
}
