import { describe, it, expect } from "vitest";
import { retrieveForTriage, retrieveForParts } from "./triage-retrieval";

describe("retrieveForTriage — guarantees warranty policy grounding regardless of phrasing", () => {
  it("includes the coverage-period policy even when the message omits warranty words", async () => {
    // Paraphrase of the ignition case with NO 'warranty/cover/claim' trigger words.
    const r = await retrieveForTriage(
      "Bought our Drovers 4B 14 months ago, the igniter clicks on every burner but none of them light.",
      4,
    );
    const ids = r.map((x) => x.chunk.id);
    expect(ids).toContain(14); // coverage periods (states ignition systems = 1 year)
    expect(ids).toContain(15); // exclusions
    expect(r.some((x) => x.chunk.type === "warranty")).toBe(true);
    expect(r.some((x) => x.chunk.product.includes("Drovers"))).toBe(true); // product chunk still present
  });

  it("includes policy for a plain rust/perforation report", async () => {
    const r = await retrieveForTriage(
      "My Station Kitchen 1800 burner tubes have rusted through with actual holes after three years.",
      4,
    );
    const ids = r.map((x) => x.chunk.id);
    expect(ids).toContain(14);
    expect(ids).toContain(15);
    expect(r.some((x) => x.chunk.product.includes("Station Kitchen"))).toBe(true);
  });

  it("guarantees the statutory consumer-guarantee source (id 17) for a lapsed-major-failure", async () => {
    // Express warranty lapsed (~6 yr) + a major component (cookbox) — the case
    // where the consumer-law flag should fire and must be groundable.
    const r = await retrieveForTriage(
      "We've had the Station Kitchen 1800 about six years and the stainless cookbox has corroded right through, holes in it now, the five-year warranty has run out.",
      4,
    );
    const ids = r.map((x) => x.chunk.id);
    expect(ids).toContain(17); // statutory consumer-guarantees note must be present
    expect(ids).toContain(14); // coverage periods (to show the 5-yr part lapsed)
  });

  it("does NOT force warranty policy onto a pure product-info question", async () => {
    const r = await retrieveForTriage("What is the rated heat input of the Drovers 4B?", 4);
    expect(r.length).toBeLessThanOrEqual(4); // no trigger → no guaranteed policy injection
  });

  it("appended policy chunks carry a numeric relevance and a chunk", async () => {
    const r = await retrieveForTriage(
      "Igniter won't spark, owned it about 14 months, what now?",
      4,
    );
    for (const x of r) {
      expect(typeof x.relevance).toBe("number");
      expect(x.relevance).toBeGreaterThanOrEqual(8);
      expect(x.chunk).toBeTruthy();
    }
  });
});

describe("retrieveForParts — guarantees the parts catalogue for the referenced product", () => {
  it("includes the Coalfield parts chunk (id 8) for a deflector/gasket query", async () => {
    const r = await retrieveForParts("heat deflector stone and lid gasket", "Coalfield Kamado", 4);
    expect(r.some((x) => x.chunk.id === 8)).toBe(true);
  });

  it("includes the Drovers parts chunk (id 4) when that product is referenced", async () => {
    const r = await retrieveForParts("burner tube and a flame tamer", "Drovers 4B Gas BBQ", 4);
    expect(r.some((x) => x.chunk.id === 4)).toBe(true);
  });

  it("works without an explicit product, from the description alone", async () => {
    const r = await retrieveForParts("lid gasket for my Coalfield kamado", undefined, 4);
    expect(r.some((x) => x.chunk.id === 8)).toBe(true);
  });
});
