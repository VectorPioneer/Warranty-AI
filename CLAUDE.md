# CLAUDE.md — Warranty AI

Guidance for any AI/agent editing this repo. Read this before changing code.

## What this is
A Next.js (App Router) + TypeScript PoC: an intelligence layer for a manufacturer's service &
warranty team that DEFLECTS (grounded cited replies), DECIDES (warranty position + statutory flag),
and DETECTS (recurring-fault Early Warning). Two capabilities: **triage** (`/api/triage`,
`submit_triage` tool) and **parts finder** (`/api/parts`, `find_parts` tool); plus a
quality-intelligence **dashboard**. Fictional brand: **Ironbark Outdoor Co.** The original single-file
prototype is `reference/warranty-ai-demo.html` (source of the corpus, retrieval, samples, ember/dark
design).

## Non-negotiables (do not regress these)

1. **The Anthropic API key is server-only.** It is read **only** in server code
   (`src/app/api/triage/route.ts` → `src/lib/anthropic.ts`). `src/lib/anthropic.ts` imports
   `"server-only"` on the first line — keep it. **Never**:
   - prefix any env var with `NEXT_PUBLIC_`,
   - import `src/lib/anthropic.ts`, `src/db/*`, or `process.env.ANTHROPIC_API_KEY` from a
     `"use client"` component,
   - call the Anthropic API from the browser.
   If you add a new server module that touches the key or the DB, import `"server-only"` in it too.

2. **Structured output via tool-use — never string parsing.** The triage result MUST come from the
   `submit_triage` tool with `tool_choice: { type: "tool", name: "submit_triage" }`, read from the
   `tool_use` block's `input` and validated with Zod (`triageResultSchema`). Do not `JSON.parse`
   model text. If you add fields, update the tool `input_schema`, the Zod schema, `TriageResult` in
   `src/lib/triage-types.ts`, the DB schema, and the API response together.

3. **Grounded only on retrieved sources.** The model must use only the chunks passed to it and must
   not invent part numbers, warranty durations, prices or policy. Unanswered questions → say so and
   route for human review. Every claim cites a source `[n]`. Keep these instructions in the system
   prompt in `src/lib/anthropic.ts`. The server reconciles `citations` with the `[n]` markers in the
   prose and strips out-of-range markers — keep that. **Do not remove `retrieveForTriage`'s warranty
   guarantee** (`src/lib/retrieval/triage-retrieval.ts`): it force-includes the policy chunks
   (ids 14–17) for any possible warranty/defect message so a coverage call is always grounded
   regardless of the customer's wording. The route must call `retrieveForTriage`, not the bare retriever.
   **Id 17 (the statutory consumer-guarantees note) MUST stay in this set:** it is the *only* source
   that grounds the `consumerLawConsideration` flag, and it does not surface lexically for a plainly
   worded lapsed-major-component failure — so without the force-include the statutory differentiator
   would silently lose its grounding. `WARRANTY_POLICY_IDS = [14, 15, 16, 17]` is asserted by a unit
   test in `triage-retrieval.test.ts`; do not narrow it back to 14–16.

4. **Retrieval stays behind the `Retriever` interface** (`src/lib/retrieval/types.ts`). Callers use
   `getRetriever()` and depend only on the interface. `KeywordRetriever` (TF-IDF) is the PoC
   implementation; `VectorRetriever` is a Phase-2 stub — don't wire a vector DB / embedding API into
   the PoC.

5. **Cost is tracked.** Every triage records `inputTokens`, `outputTokens`, and `costUsd`
   (`src/lib/pricing.ts`) on the ticket. Keep the dashboard's spend totals working.

6. **Routing override is a safety net — keep it server-side and deterministic.**
   `applyRoutingOverride` (`src/lib/triage-policy.ts`) MUST escalate to "Escalations / Manager" on
   confidence < 0.6, category === "Complaint", or `warranty.consumerLawConsideration.flag`. The route
   applies it after the model returns; the UI shows the reasons. Don't let the model's own
   priority/queue bypass this.

7. **No legal determinations.** `consumerLawConsideration` is a *flag for human/legal review*, never a
   conclusion. The prompt, the tool-schema description, and the UI all say so — keep it that way.
   `warranty.status` is the STATED (express) position; the statutory angle is separate.

8. **Parts SKUs are grounded too.** `find_parts` must only return part numbers that literally appear
   in the sources (the route also filters by substring match); vague → `needPhoto: true`. Never guess
   a SKU.

9. **Component drives quality intelligence.** Triage rows carry a `component`; the Early Warning in
   `src/lib/quality.ts` (`computeFaultSignals`) groups by `(product, component)`. Keep `component`
   populated on triage and keep the algorithm pure/deterministic (it takes `nowMs`).

10. **`npm run typecheck` and `npm run test` must stay green.** TypeScript is strict.

## Warranty logic (must stay correct)
Compare the faulty component to the coverage periods + exclusions (corpus ids 14–16; id 17 is the
separate statutory consumer-guarantees note that grounds `consumerLawConsideration`) using the time
the customer states they've owned the product. No date → "Needs review" + ask for proof of purchase.
Cosmetic issues (surface rust, tea-staining, paint, discolouration, fading) are **excluded**;
perforation / structural failure of a **covered** component is a defect. Canonical checks:
- ignition fault at 14 months → **Likely not covered** (ignition = 1-year part).
- cookbox perforation at 3 years → **Likely covered** (cookbox = 5-year part; perforation is a defect, not cosmetic).

## Stack / conventions
- Next.js 16 App Router, React 19, TypeScript (strict), Tailwind v4 (CSS-first: `@import
  "tailwindcss"` + tokens in `src/app/globals.css`), `@anthropic-ai/sdk`, Zod 4, Drizzle ORM.
- Persistence defaults to **SQLite via libsql** (`@libsql/client`) for zero-setup local dev; schema
  is driver-agnostic (`src/db/schema.ts` SQLite, `src/db/schema.pg.ts` Postgres). Migrations live in
  `./drizzle` and auto-apply at runtime (`ensureMigrated()`).
- Path alias `@/*` → `src/*`. **Exception:** `src/db/schema.ts` uses a *relative* import for
  `triage-types` because `drizzle-kit` doesn't resolve the alias — keep it relative.
- Ember/dark theme: edit tokens/classes in `src/app/globals.css`; fonts (Fraunces / IBM Plex Sans /
  IBM Plex Mono) are wired via `next/font` in `src/app/layout.tsx`.

## Out of scope (Phase 2 — do not build unless asked)
Auth, real email/helpdesk (Front/Zendesk), Microsoft 365 / ERP connectors, vector DB, multi-tenant,
live warranty-record/purchase-date lookups.

## Verifying changes
```bash
npm run typecheck && npm run test     # must pass
npm run build                         # must succeed
# with a key in .env.local:
npm run dev                           # then: node scripts/smoke.mjs  (5 samples + 2 edge cases)
```
