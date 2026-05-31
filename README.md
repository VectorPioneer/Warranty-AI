# Warranty AI — Service & Warranty Operations

An **intelligence layer** for an outdoor-products manufacturer's service & warranty team
(barbecues, outdoor kitchens, kamado, camping, patio heaters). It does three jobs, not just chat:

- **DEFLECT** repetitive enquiries with grounded, cited answers an agent can send;
- **DECIDE** warranty positions consistently and safely (with a statutory-rights safety flag);
- **DETECT** recurring product-quality problems early.

Fictional brand in the data: **Ironbark Outdoor Co.** Built with Next.js (App Router) + TypeScript.
**Every model call runs server-side** — the Anthropic API key is never exposed to the browser.

> **Decision support, not legal advice.** This system never issues legal determinations. Warranty
> output — including any consumer-guarantee flag — is decision support for a human to action.

---

## Capabilities

1. **Triage & grounded reply** (`POST /api/triage`). A single server-side Claude call uses **forced
   tool-use** (`submit_triage`) to classify (category + **component**), route, set a **confidence**,
   make a **stated-warranty** determination + reason, raise a **consumer-guarantee consideration
   flag** when statutory rights may apply, and draft a cited reply. Every claim cites a source `[n]`,
   grounded **only** on retrieved chunks. A deterministic **routing override** then escalates to a
   human manager on low confidence (< 0.6), complaints, or a consumer-guarantee flag — and the UI
   shows why.
2. **Parts finder** (`POST /api/parts`). A second console tab + the `find_parts` tool identify
   replacement SKUs **only** from the parts catalogue (never guessed). If the description is too
   vague, it returns `needPhoto` and the UI asks the customer for a photo of the part / exploded
   diagram.
3. **Quality intelligence** (`/dashboard`). Every triage/parts result is persisted; the dashboard
   computes an **Early Warning** signal — recurring `(product, component)` clusters whose recent
   share exceeds their historical baseline — plus deflection rate, spend, and breakdowns.

## Pages

- **`/` — Service console.** Tabs for **Triage & reply** and **Parts finder**. The triage view shows
  retrieval → triage card (category / component / priority / route, escalation reason, confidence
  meter) → warranty card (stated status + reason + a distinct consumer-guarantee callout when set) →
  drafted reply with clickable `[n]` chips that highlight sources → sources with relevance bars →
  spend. Keeps the "How this works / honest scope" panel.
- **`/dashboard` — Operations & quality.** KPIs (tickets, deflection-eligible %, AI spend,
  early-warning flags), a prominent **Early Warning** section, breakdowns by category / component /
  warranty status, tickets over time, top products, and recent tickets.

---

## Quick start

```bash
npm install
cp .env.example .env.local          # then set ANTHROPIC_API_KEY=sk-ant-...
npm run seed                        # ~30 sample tickets incl. a live Early Warning (optional)
npm run dev                         # http://localhost:3000
```

No database to set up — persistence defaults to a zero-setup SQLite file (`./warranty.db`, via
libsql) and migrations apply automatically. Retrieval, the dashboard and the UI work without a key;
only the model calls need `ANTHROPIC_API_KEY`.

**Verify the model behavior** (needs a key + a running dev server):

```bash
npm run smoke        # 5 triage samples + asserts ignition@14mo → not covered, perforation@3yr → covered
npm run smoke:parts  # parts lookups: asserts CF-DEF / CF-GSK / BT-4S surface, vague → needs photo
```

### Environment variables

| Variable            | Required | Default              | Notes                                                              |
| ------------------- | -------- | -------------------- | ------------------------------------------------------------------ |
| `ANTHROPIC_API_KEY` | **yes**  | —                    | Server-only. **Never** prefix anything with `NEXT_PUBLIC_`.        |
| `ANTHROPIC_MODEL`   | no       | `claude-sonnet-4-6`  | `claude-haiku-4-5` is the cheap high-volume option.                |
| `DATABASE_URL`      | no       | — (uses SQLite)      | Set a Postgres URL for production (see "Going to Postgres").       |
| `SQLITE_PATH`       | no       | `./warranty.db`      | Path to the local SQLite file when `DATABASE_URL` is unset.        |

### Scripts

| Script                | Does                                                            |
| --------------------- | -------------------------------------------------------------- |
| `npm run dev`         | Start the dev server.                                          |
| `npm run build`       | Production build.                                              |
| `npm run typecheck`   | `tsc --noEmit` (must pass).                                    |
| `npm run test`        | Vitest — retrieval, routing override, fault-signal unit tests. |
| `npm run seed`        | Load ~30 sample historical tickets (replaces existing rows).   |
| `npm run smoke`       | Live triage smoke test (needs key + dev server).               |
| `npm run smoke:parts` | Live parts-finder smoke test.                                  |
| `npm run db:generate` | Regenerate the Drizzle migration from `src/db/schema.ts`.      |

---

## Architecture & hard rules

```text
Browser ──POST /api/triage──▶ Route Handler (server)
                                 │  1. Zod-validate { message } (≤6000 chars)
                                 │  2. retrieveForTriage(message, 4)  ← Retriever + warranty-policy guarantee
                                 │  3. runTriage()        ← server-only Anthropic, forced submit_triage tool-use
                                 │  4. applyRoutingOverride()  ← deterministic escalation safety net
                                 │  5. insertTicket()     ← Drizzle / tickets ledger (quality + spend)
                                 └─▶ { category, component, priority, queue, summary, confidence,
                                        warranty:{ status, reason, consumerLawConsideration },
                                        reply, citations, escalation, sources, usage }
```

1. **Secrets server-only.** `ANTHROPIC_API_KEY` is read only in server modules; `src/lib/anthropic.ts`
   imports `"server-only"`. Nothing is `NEXT_PUBLIC_*`; `.env.local` is gitignored.
2. **Structured output via tool-use** (`submit_triage`, `find_parts`) with
   `tool_choice: { type:"tool", name }` — read from the `tool_use` block's `input`, Zod-validated.
   Never parsed from a string.
3. **Grounded only on retrieved sources** — no invented part numbers, durations, prices or policy;
   uncovered → say so and route to a human. Citations are reconciled with the `[n]` markers in the
   prose. `retrieveForTriage` guarantees the warranty policy is in the source set for any possible
   warranty/defect message, so a coverage call is always grounded regardless of phrasing.
4. **Retrieval behind a `Retriever` interface.** `KeywordRetriever` (TF-IDF) now; `VectorRetriever`
   is a documented Phase-2 stub.
5. **No legal determinations.** The consumer-guarantee flag is a *flag for human/legal review*, never
   a conclusion — stated in the UI, the prompt, and here.
6. **Cost tracked** per call (`src/lib/pricing.ts`); spend totals on the dashboard.

### Key files

| Path                                       | Role                                                            |
| ------------------------------------------ | -------------------------------------------------------------- |
| `src/lib/corpus.ts`                        | 17 manual/warranty chunks (incl. a statutory-rights note) + samples. |
| `src/lib/retrieval/`                       | `Retriever`, `KeywordRetriever`, `VectorRetriever` stub, `retrieveForTriage` / `retrieveForParts`. |
| `src/lib/anthropic.ts`                     | **server-only** Claude client + `submit_triage` + `find_parts` tools. |
| `src/lib/triage-policy.ts`                 | Deterministic routing override (escalation).                   |
| `src/lib/quality.ts`                       | `computeFaultSignals` — the Early Warning algorithm (pure).     |
| `src/lib/pricing.ts` / `triage-types.ts`   | Cost map; shared enums/types (client-safe).                    |
| `src/app/api/triage` / `api/parts`         | The two route handlers.                                        |
| `src/db/*`                                 | Drizzle schema (SQLite + Postgres), client (auto-migrate), queries. |
| `scripts/seed.mjs`                         | Seed ~30 tickets with a deliberate Early-Warning cluster.       |

### Quality-intelligence algorithm

`computeFaultSignals` groups triage tickets by `(product, component)`, compares each group's **recent
share** (last `windowDays`=14, capped at `windowCount`=30) to its **baseline share** across all
history, and flags clusters where the recent share exceeds the baseline by a `ratio` (1.5×) with at
least `minRecentCount` (3) recent occurrences. The seed plants a Drovers 4B / Ignition cluster so an
Early Warning fires on first load.

### Cost note

Prices in `src/lib/pricing.ts` are **illustrative** (USD per million tokens) — verify against current
Anthropic pricing. `ANTHROPIC_MODEL=claude-haiku-4-5` lowers cost for high volume.

---

## Going to Postgres (production)

The PoC defaults to SQLite for zero setup; the schema is **driver-agnostic**. To switch: install
`postgres`, point `src/db/client.ts` at `drizzle-orm/postgres-js` importing `* as schema from
"./schema.pg"` (see the header comment in `src/db/schema.pg.ts`), set `dialect: "postgresql"` in
`drizzle.config.ts`, set `DATABASE_URL`, and run `npm run db:generate && npm run db:migrate`.
Production retrieval plugs into the same `Retriever` interface — see
`src/lib/retrieval/vector-retriever.ts`.

---

## Out of scope (Phase 2 — intentionally NOT built)

Auth/login · real email or helpdesk (Front/Zendesk) integration · Microsoft 365 / ERP / inventory
connectors · vector retrieval · multi-tenant · **multi-region warranty rules + multi-language**
(the architecture avoids hard-coding one region/language, but i18n is not implemented) · live
purchase-date / parts-stock lookups. Single-user PoC over seeded data.

## Notes

- The original single-file prototype is at `reference/warranty-ai-demo.html` — corpus, retrieval,
  samples and ember/dark design are ported from it; the architectural change is that every model
  call now runs server-side.
- Persistence is resilient: a ticket is written on every successful result, but a persistence hiccup
  is logged, not fatal (triage success ≠ persistence success) so an agent never loses a draft.
- Driver choice: **libsql** (`@libsql/client`) is used for SQLite because it ships precompiled
  binaries; `better-sqlite3` would need a local C++ toolchain. The Drizzle `sqliteTable` schema is
  identical either way.
