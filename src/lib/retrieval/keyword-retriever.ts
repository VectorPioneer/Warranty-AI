import { CORPUS, type CorpusChunk } from "@/lib/corpus";
import type { Retriever, RetrievedChunk } from "./types";

/**
 * KeywordRetriever — TF-IDF retrieval over the seeded corpus, ported from the
 * reference prototype. Zero infrastructure: no vector DB, no embedding API.
 *
 * It adds two lightweight, real RAG techniques:
 *   • synonym expansion at query/index time to lift recall, and
 *   • a product-name boost so the right product's chunks surface, plus a small
 *     boost so warranty policy appears on coverage questions.
 *
 * The index is built once per instance from the supplied corpus.
 */

/** Synonym expansion to lift recall (a real, lightweight RAG technique). */
const SYN: Record<string, string[]> = {
  light: ["ignite", "ignition", "spark", "lighting", "fire"],
  ignite: ["light", "ignition", "spark"],
  spark: ["ignite", "ignition", "light"],
  wont: ["will", "not", "won", "cannot", "cant"],
  rust: ["rusted", "rusting", "corrosion", "corroded", "rusty"],
  hole: ["holes", "perforated", "perforation"],
  flame: ["flames", "burner"],
  simmer: ["low", "turn", "control", "adjust"],
  refund: ["replacement", "money", "return"],
  covered: ["warranty", "guarantee", "cover", "claim"],
  warranty: ["covered", "guarantee", "claim", "cover"],
  part: ["parts", "replacement", "spare", "diagram"],
  crack: ["cracked", "cracking", "crazing"],
  temperature: ["temp", "heat", "hot", "hotter"],
  gasket: ["seal", "felt"],
};

const STOP = new Set(
  "a an the is are was were be been being to of in on at for and or but with from this that these those it its as by we our you your i me my they them he she his her about have has had do does did so if then than into out up down over under not no yes can could will would should may might just get got it's i've i'm".split(
    " ",
  ),
);

function tokenize(s: string): string[] {
  const base = (s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
  const out: string[] = [];
  for (const w of base) {
    out.push(w);
    const syns = SYN[w];
    if (syns) for (const e of syns) out.push(e);
  }
  return out;
}

interface IndexedDoc {
  chunk: CorpusChunk;
  tf: Record<string, number>;
  len: number;
}

export class KeywordRetriever implements Retriever {
  private readonly docs: IndexedDoc[];
  private readonly idf: Record<string, number>;

  constructor(corpus: CorpusChunk[] = CORPUS) {
    const df: Record<string, number> = {};
    this.docs = corpus.map((chunk) => {
      const toks = tokenize(`${chunk.title} ${chunk.product} ${chunk.type} ${chunk.text}`);
      const tf: Record<string, number> = {};
      for (const t of toks) tf[t] = (tf[t] ?? 0) + 1;
      for (const t of Object.keys(tf)) df[t] = (df[t] ?? 0) + 1;
      return { chunk, tf, len: toks.length };
    });

    const n = corpus.length;
    this.idf = {};
    for (const t of Object.keys(df)) {
      this.idf[t] = Math.log((n + 1) / (df[t]! + 0.5));
    }
  }

  /** Synchronous core, exposed for unit tests; `retrieve()` wraps it in a Promise. */
  search(query: string, k: number): RetrievedChunk[] {
    const q = tokenize(query);
    if (q.length === 0) return [];

    const ql = query.toLowerCase();

    const scored = this.docs
      .map((d) => {
        let s = 0;
        const seen: Record<string, boolean> = {};
        for (const t of q) {
          if (d.tf[t] && !seen[t]) {
            s += (1 + Math.log(d.tf[t]!)) * (this.idf[t] ?? 0);
            seen[t] = true;
          }
        }

        // Boost if the product's leading name token appears in the query.
        const pname = d.chunk.product.toLowerCase().split(" ")[0]!;
        if (pname.length > 3 && ql.includes(pname)) s *= 1.6;

        // Small boost so the warranty policy surfaces on coverage questions.
        if (
          d.chunk.type === "warranty" &&
          /(warrant|cover|claim|guarantee|refund|years|year)/.test(ql)
        ) {
          s += 1.2;
        }

        return { chunk: d.chunk, score: s };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, k);

    const max = scored.length ? scored[0]!.score : 1;
    return scored.map((x) => ({
      chunk: x.chunk,
      score: x.score,
      relevance: Math.max(8, Math.round((x.score / max) * 100)),
    }));
  }

  retrieve(query: string, k: number): Promise<RetrievedChunk[]> {
    return Promise.resolve(this.search(query, k));
  }
}
