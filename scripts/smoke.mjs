#!/usr/bin/env node
/**
 * Smoke test — runs the 5 sample messages through the live POST /api/triage and
 * checks the two warranty edge cases. Requires the dev server running with a
 * valid ANTHROPIC_API_KEY:
 *
 *   npm run dev          # in one terminal
 *   node scripts/smoke.mjs   (or: npm run smoke)
 *
 * Optional: BASE_URL=http://localhost:3000 node scripts/smoke.mjs
 */

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

const SAMPLES = [
  {
    tag: "Ignition",
    text:
      "We bought our Drovers 4B about 14 months ago. The igniter clicks on every burner but none of them will light anymore. I can still light it with a match through the hole and it runs fine after that. Is the ignition covered, and how do I fix it?",
    expectWarranty: "Likely not covered", // ignition = 1-year part, owned 14 months
  },
  {
    tag: "Rust",
    text:
      "I've had the Station Kitchen 1800 for just over three years. The burner tubes have rusted through — there are actual holes and the flames are uneven now. Everything else looks okay. Can I get replacement burners under warranty?",
    expectWarranty: "Likely covered", // stainless burners = 5-year part, perforation = defect
  },
  {
    tag: "Camping",
    text:
      "Just got the Swagman two-burner for a camping trip last month. The flame is huge and I can't turn it down low enough to simmer, it scorches everything. Is it faulty?",
  },
  {
    tag: "Parts",
    text:
      "Hi, could you tell me the part numbers for the heat deflector stone and the lid gasket on the Coalfield kamado? I'd like to order replacements.",
  },
  {
    tag: "Complaint",
    text:
      "This is the THIRD season my BBQ has given me grief. Now the whole hood is rusting and the paint is peeling off after barely two years of light use. This is unacceptable for the price — I want a refund or a replacement unit.",
  },
  {
    tag: "Consumer law",
    text:
      "We've had the Station Kitchen 1800 for about six years and the stainless cookbox has corroded right through — there are actual holes in it now. I know the five-year warranty has run out, but surely a cookbox shouldn't rot through this quickly for a premium outdoor kitchen?",
    expectConsumerLawFlag: true, // major component, express warranty lapsed → statutory flag + escalate
  },
];

const pad = (s, n) => String(s).padEnd(n);
let failures = 0;

console.log(`\nWarranty AI smoke test → ${BASE}/api/triage\n${"─".repeat(72)}`);

for (const s of SAMPLES) {
  try {
    const res = await fetch(`${BASE}/api/triage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: s.text }),
    });
    const data = await res.json();
    if (!res.ok) {
      failures++;
      console.log(`✗ ${pad(s.tag, 10)} HTTP ${res.status} — ${data?.error ?? "error"}`);
      continue;
    }

    const w = data.warranty?.status ?? "?";
    const flag = data.warranty?.consumerLawConsideration?.flag === true;
    const esc = data.escalation?.escalated === true;
    const cites = Array.isArray(data.citations) ? data.citations.join(",") : "";
    let mark = "•";
    const notes = [];

    if (s.expectWarranty) {
      const ok = w === s.expectWarranty;
      if (!ok) failures++;
      mark = ok ? "✓" : "✗";
      notes.push(`warranty expected ${s.expectWarranty}`);
    }
    if (s.expectConsumerLawFlag) {
      const ok = flag && esc;
      if (!ok) failures++;
      mark = ok ? "✓" : "✗";
      notes.push("expected consumer-law flag + escalation");
    }

    console.log(
      `${mark} ${pad(s.tag, 12)} ${pad(data.category, 15)} ${pad(data.priority, 7)} → ${pad(
        data.queue,
        22,
      )} | warranty: ${pad(w, 18)}${flag ? " ⚑" : "  "}${esc ? " ⤴" : "  "} | [${cites}] | $${(
        data.usage?.costUsd ?? 0
      ).toFixed(5)}${notes.length ? `   (${notes.join("; ")})` : ""}`,
    );

    // grounding sanity: every cited number must exist in the returned sources
    const srcNums = new Set((data.sources ?? []).map((x) => x.number));
    for (const c of data.citations ?? []) {
      if (!srcNums.has(c)) {
        failures++;
        console.log(`    ⚠ citation [${c}] has no matching source — possible hallucinated cite`);
      }
    }
  } catch (err) {
    failures++;
    console.log(`✗ ${pad(s.tag, 10)} request failed — ${err instanceof Error ? err.message : err}`);
  }
}

console.log("─".repeat(72));
if (failures === 0) {
  console.log("✓ all samples triaged; both warranty edge cases correct.\n");
  process.exit(0);
} else {
  console.log(`✗ ${failures} check(s) failed.\n`);
  process.exit(1);
}
