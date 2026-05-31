import { describe, it, expect } from "vitest";
import { KeywordRetriever } from "./keyword-retriever";
import { SAMPLES } from "@/lib/corpus";

const retriever = new KeywordRetriever();
const K = 4;

function products(query: string) {
  return retriever.search(query, K).map((r) => r.chunk.product);
}
function types(query: string) {
  return retriever.search(query, K).map((r) => r.chunk.type);
}

describe("KeywordRetriever — general behavior", () => {
  it("returns nothing for an empty / stopword-only query", () => {
    expect(retriever.search("", K)).toHaveLength(0);
    expect(retriever.search("the a of to", K)).toHaveLength(0);
  });

  it("returns at most k results, ranked, with the top normalized to 100", () => {
    for (const s of SAMPLES) {
      const res = retriever.search(s.text, K);
      expect(res.length).toBeGreaterThan(0);
      expect(res.length).toBeLessThanOrEqual(K);
      expect(res[0]!.relevance).toBe(100);
      // relevance is monotonically non-increasing
      for (let i = 1; i < res.length; i++) {
        expect(res[i]!.relevance).toBeLessThanOrEqual(res[i - 1]!.relevance);
        expect(res[i]!.relevance).toBeGreaterThanOrEqual(8); // floor
      }
    }
  });

  it("async retrieve() matches the sync search()", async () => {
    const q = SAMPLES[0]!.text;
    const a = await retriever.retrieve(q, K);
    const b = retriever.search(q, K);
    expect(a.map((x) => x.chunk.id)).toEqual(b.map((x) => x.chunk.id));
  });

  it("boosts the named product so its chunks lead", () => {
    expect(products("Coalfield kamado")[0]).toContain("Coalfield");
    expect(products("Drovers 4B")[0]).toContain("Drovers");
  });
});

describe("KeywordRetriever — per-sample top-k is sensible", () => {
  it("Ignition sample → Drovers 4B + the warranty policy", () => {
    const p = products(SAMPLES[0]!.text);
    const t = types(SAMPLES[0]!.text);
    expect(p.some((x) => x.includes("Drovers"))).toBe(true);
    expect(t).toContain("warranty"); // coverage question pulls in the policy
  });

  it("Rust sample → Station Kitchen 1800 + the warranty policy", () => {
    const p = products(SAMPLES[1]!.text);
    const t = types(SAMPLES[1]!.text);
    expect(p.some((x) => x.includes("Station Kitchen"))).toBe(true);
    expect(t).toContain("warranty");
  });

  it("Camping sample → Swagman Camp Stove leads", () => {
    const p = products(SAMPLES[2]!.text);
    expect(p.some((x) => x.includes("Swagman"))).toBe(true);
  });

  it("Parts sample → Coalfield Kamado parts chunk is retrieved", () => {
    const res = retriever.search(SAMPLES[3]!.text, K);
    expect(res.some((r) => r.chunk.product.includes("Coalfield") && r.chunk.type === "parts")).toBe(
      true,
    );
  });

  it("Complaint sample → surfaces the warranty policy (rust/paint exclusions)", () => {
    const t = types(SAMPLES[4]!.text);
    expect(t).toContain("warranty");
  });
});
