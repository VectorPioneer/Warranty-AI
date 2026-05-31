#!/usr/bin/env node
/**
 * Parts-finder smoke test — runs sample part lookups through the live
 * POST /api/parts and checks the expected SKUs surface (and that a vague query
 * asks for a photo). Requires the dev server running with a valid key:
 *
 *   npm run dev          # one terminal
 *   npm run smoke:parts  # another
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";

const CASES = [
  {
    label: "Coalfield deflector + gasket",
    body: {
      description: "I need the heat deflector stone and the lid gasket for my Coalfield kamado.",
      product: "Coalfield Kamado",
    },
    expectSkus: ["CF-DEF", "CF-GSK"],
  },
  {
    label: "Drovers burner tube",
    body: { description: "Replacement burner tube for the Drovers 4B.", product: "Drovers 4B Gas BBQ" },
    expectSkus: ["BT-4S"],
  },
  {
    label: "Vague → needs photo",
    body: { description: "The round stone thing inside my charcoal cooker is cracked." },
    expectNeedPhoto: true,
  },
];

const pad = (s, n) => String(s).padEnd(n);
let failures = 0;
console.log(`\nParts-finder smoke → ${BASE}/api/parts\n${"─".repeat(72)}`);

for (const c of CASES) {
  try {
    const res = await fetch(`${BASE}/api/parts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(c.body),
    });
    const data = await res.json();
    if (!res.ok) {
      failures++;
      console.log(`✗ ${pad(c.label, 28)} HTTP ${res.status} — ${data?.error ?? "error"}`);
      continue;
    }
    const skus = (data.candidates ?? []).map((x) => x.partNumber);
    let ok = true;
    if (c.expectSkus) ok = c.expectSkus.every((s) => skus.includes(s));
    if (c.expectNeedPhoto) ok = data.needPhoto === true;
    if (!ok) failures++;
    console.log(
      `${ok ? "✓" : "✗"} ${pad(c.label, 28)} SKUs:[${skus.join(", ")}] needPhoto:${data.needPhoto}` +
        (c.expectSkus ? `  (expect ${c.expectSkus.join(", ")})` : "") +
        (c.expectNeedPhoto ? `  (expect needPhoto)` : ""),
    );
  } catch (err) {
    failures++;
    console.log(`✗ ${pad(c.label, 28)} request failed — ${err instanceof Error ? err.message : err}`);
  }
}

console.log("─".repeat(72));
console.log(failures === 0 ? "✓ parts finder behaving as expected.\n" : `✗ ${failures} check(s) failed.\n`);
process.exit(failures === 0 ? 0 : 1);
