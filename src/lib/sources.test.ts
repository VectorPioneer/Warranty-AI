import { describe, it, expect } from "vitest";
import { extractSkus } from "./sources";
import { CORPUS } from "./corpus";

const coalfieldParts = CORPUS.find((c) => c.id === 8)!.text;
const droversParts = CORPUS.find((c) => c.id === 4)!.text;

describe("extractSkus — grounds parts SKUs by exact membership", () => {
  it("extracts whole SKUs from a parts chunk", () => {
    const skus = extractSkus(coalfieldParts);
    expect(skus.has("CF-DEF")).toBe(true);
    expect(skus.has("CF-GSK")).toBe(true);
    expect(skus.has("CF-FB")).toBe(true);
  });

  it("rejects partial / truncated SKUs and stray words (the substring hole)", () => {
    const skus = extractSkus(droversParts); // contains BT-4S, FT-200, IG-AA, ...
    expect(skus.has("BT-4S")).toBe(true);
    expect(skus.has("BT-4")).toBe(false); // partial must NOT count as grounded
    expect(skus.has("FT-2")).toBe(false);
    expect(skus.has("STONE")).toBe(false);
    expect(skus.has("CF-999")).toBe(false); // invented SKU
  });

  it("is case-insensitive on the needle", () => {
    const skus = extractSkus(coalfieldParts);
    expect(skus.has("cf-def".toUpperCase())).toBe(true);
  });
});
