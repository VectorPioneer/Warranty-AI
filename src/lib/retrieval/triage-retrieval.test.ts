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

  it("force-includes the FULL warranty policy set [14,15,16,17] for a lapsed-major-component failure (statutory-flag guard)", async () => {
    // GUARD (CLAUDE.md non-negotiable #3): a lapsed express warranty (~6 yr) on a MAJOR
    // component (cookbox) is exactly when consumerLawConsideration should fire. Id 17 (the
    // statutory consumer-guarantees note) is the ONLY source that grounds that flag and does
    // NOT surface lexically here, so it must be force-included alongside 14–16. If a future
    // "reconcile to the docs" edit narrows WARRANTY_POLICY_IDS back to 14–16, this test fails.
    const r = await retrieveForTriage(
      "We've had the Station Kitchen 1800 about six years and the stainless cookbox has corroded right through, holes in it now, the five-year warranty has run out.",
      4,
    );
    const ids = r.map((x) => x.chunk.id);
    for (const id of [14, 15, 16, 17]) {
      expect(ids, `warranty policy chunk ${id} must be force-included`).toContain(id);
    }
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
