# Warranty AI — Technical Reference

> An intelligence layer for a manufacturer's service & warranty team. Built as a
> Next.js 16 (App Router) + TypeScript proof-of-concept for the fictional brand
> **Ironbark Outdoor Co.** This document describes the system as it is actually
> implemented in the code. Where the code and `CLAUDE.md` diverge, the code is
> documented and the divergence is called out.

---

## 1. What it does — the three "D"s

Warranty AI turns an inbound customer service message into a grounded, cited,
decision-supported draft for a human agent, and rolls every ticket up into a
product-quality signal.

| Capability | Verb | Where | Output |
|---|---|---|---|
| **Triage** | DEFLECT + DECIDE | `POST /api/triage`, `submit_triage` tool | Category/component classification, deterministic routing, **stated** warranty position + a **statutory-rights flag**, and a grounded cited reply |
| **Parts finder** | — | `POST /api/parts`, `find_parts` tool | Grounded replacement-part SKUs, or a "need a photo" fallback |
| **Quality dashboard** | DETECT | `/dashboard` (server-rendered) | Spend totals, ticket volumes, deflection rate, and a recurring-fault **Early Warning** engine |

Three principles run through the whole system and are treated as non-negotiable
invariants (see [§13](#13-security--correctness-invariants)):

1. **The Anthropic API key is server-only.** It is read in exactly one module.
2. **Structured output comes from forced tool-use, never string parsing.**
3. **The model is grounded only on retrieved sources** and must cite every claim `[n]`.

---

## 2. Architecture at a glance

```
                         Browser (React 19, "use client" consoles)
                                   │  fetch JSON
                                   ▼
        ┌──────────────────────────────────────────────────────────┐
        │  Next.js Route Handlers (runtime = "nodejs")              │
        │  src/app/api/triage/route.ts   src/app/api/parts/route.ts │
        └───────────┬───────────────────────────────┬──────────────┘
                    │ 1. validate (Zod)             │
                    ▼                                │
        retrieveForTriage / retrieveForParts        │  TOP_K = 4
        (src/lib/retrieval/triage-retrieval.ts)      │  force-includes policy/parts chunks
                    │ RetrievedChunk[]               │
                    ▼                                │
        runTriage / runFindParts  ◄──── SERVER-ONLY boundary (key read here)
        (src/lib/anthropic.ts)            forced tool_choice → Zod validate → ground
                    │ { result, usage }              │
                    ▼                                │
        applyRoutingOverride (triage only)           │  deterministic safety net
        (src/lib/triage-policy.ts)                   │
                    │                                ▼
                    ├──────────────► insertTicket (resilient, non-fatal)
                    │                src/db/queries.ts → Drizzle → libsql/SQLite
                    ▼
        TriageResponse / PartsResponse (JSON)
                    │
                    ▼
        Dashboard reads the ticket ledger:  getDashboardData() → computeFaultSignals()
```

**Request lifecycle (triage):** validate JSON → validate shape → retrieve + guarantee
warranty policy is present → forced-tool-use model call → Zod-validate the tool input →
reconcile/strip citations → deterministic routing override → persist ticket (best-effort)
→ return the full contract.

---

## 3. Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | **Next.js 16.2.6** (App Router, Turbopack) | `runtime = "nodejs"` on all server routes |
| UI | **React 19.2.6** | Only 3 components are `"use client"` |
| Language | **TypeScript 6.0.3**, `strict: true` | ES2022, bundler resolution |
| Model SDK | **@anthropic-ai/sdk 0.100.1** | Default model `claude-sonnet-4-6` |
| Validation | **Zod 4.4.3** | Request bodies + tool-output validation |
| ORM | **Drizzle ORM 0.45.2** | Driver-agnostic schema |
| Database | **libsql / SQLite** (`@libsql/client 0.17.3`) | Zero-setup; Postgres mapping provided |
| Styling | **Tailwind v4** (`@tailwindcss/postcss 4.3.0`) | CSS-first; tokens in `globals.css` |
| Tests | **Vitest 4.1.7** | `src/**/*.test.ts`, node env |
| Fonts | Fraunces / IBM Plex Sans / IBM Plex Mono | via `next/font` |

Dependencies are **exact-pinned** (no caret ranges).

---

## 4. Repository layout

```
src/
  app/
    layout.tsx              Root layout: fonts (next/font) + globals.css + metadata
    page.tsx               "/" home (server) → SiteHeader + ServiceConsole + HowItWorks
    dashboard/page.tsx     "/dashboard" (server, force-dynamic, nodejs) → getDashboardData()
    api/
      triage/route.ts      POST /api/triage   (message → TriageResponse)
      parts/route.ts       POST /api/parts    (description → PartsResponse)
    globals.css            Tailwind v4 + all design tokens/classes (monochrome theme)
  components/
    SiteHeader.tsx         Brand + nav (server)
    HowItWorks.tsx         Pipeline disclosure (server)
    ServiceConsole.tsx     Tab container          ("use client")
    TriageConsole.tsx      Triage UI + fetch      ("use client")
    PartsFinder.tsx        Parts UI + fetch       ("use client")
  lib/
    anthropic.ts           SERVER-ONLY model layer: prompts, tools, runTriage/runFindParts
    pricing.ts             Per-model token pricing → costUsd
    triage-types.ts        Client-safe enums + request/response interfaces (source of truth)
    triage-policy.ts       applyRoutingOverride (deterministic escalation)
    sources.ts             toTriageSources, primaryProduct, extractSkus (SKU grounding)
    corpus.ts              The 17-chunk knowledge base + TYPE_LABEL + SAMPLES
    quality.ts             computeFaultSignals (recurring-fault Early Warning)
    retrieval/
      types.ts             Retriever interface + RetrievedChunk
      index.ts             getRetriever() factory (singleton KeywordRetriever)
      keyword-retriever.ts TF-IDF implementation (PoC)
      vector-retriever.ts  Phase-2 stub (throws)
      triage-retrieval.ts  retrieveForTriage / retrieveForParts (the guarantees)
  db/
    schema.ts              tickets table (SQLite/libsql) — RELATIVE import of triage-types
    schema.pg.ts           tickets table (Postgres mapping, not wired in)
    client.ts              libsql client + ensureMigrated() (SERVER-ONLY)
    queries.ts             insertTicket + getDashboardData (SERVER-ONLY)
drizzle/                   Migrations (0000_busy_lucky_pierre.sql) + journal/snapshot
scripts/
  seed.mjs                 ~30 deterministic historical tickets (incl. an Early-Warning cluster)
  smoke.mjs                5 samples + 2 edge cases against live /api/triage
  smoke-parts.mjs          3 cases against live /api/parts
```

---

## 5. Core data contracts

All enums and request/response interfaces live in
[src/lib/triage-types.ts](../src/lib/triage-types.ts). This file is **client-safe**
(no `server-only`, no SDK imports), so the same types back the tool schema, Zod
validation, persistence, the API response, and the UI.

### Enums

| Enum | Values |
|---|---|
| `CATEGORIES` (6) | Warranty claim, Troubleshooting, Parts request, Product info, **Complaint**, Other |
| `PRIORITIES` (4) | Urgent, High, Normal, Low |
| `QUEUES` (5) | Warranty Team, Technical Support, Spare Parts, General Enquiries, **Escalations / Manager** |
| `WARRANTY_STATUSES` (4) | Likely covered, Likely not covered, Needs review, Not applicable |
| `COMPONENTS` (8) | Ignition, Burner/Cookbox, Regulator/Gas, Ceramic, Finish/Cosmetic, Grates/Tamers, Electronics/Motor, Other |

### Key interfaces

```ts
interface TriageResult {            // produced by the model via submit_triage
  category: Category;
  component: Component;             // drives the DETECT quality signal
  priority: Priority;
  queue: Queue;
  summary: string;                 // ≤ 22 words
  confidence: number;              // 0–1, self-assessed
  warranty: WarrantyDetermination;
  reply: string;                   // 60–130 words, opens "Hi there,", contains [n]
  citations: number[];             // source numbers
}

interface WarrantyDetermination {
  status: WarrantyStatus;          // the STATED (express) position
  reason: string;
  consumerLawConsideration: { flag: boolean; note: string };  // a FLAG, never a conclusion
}

interface TriageResponse extends TriageResult {   // POST /api/triage body
  escalation: Escalation;          // { escalated, reasons[] } — server-added
  sources: TriageSource[];         // server-added
  usage: Usage;                    // server-added spend ledger entry
}

interface FindPartsResult { candidates: PartCandidate[]; needPhoto: boolean }
interface PartsResponse extends FindPartsResult { sources: TriageSource[]; usage: Usage }

interface TriageSource {           // a flattened retrieved chunk for response + UI
  number: number;                  // 1-based; UI anchors it as id="src-${number}"
  product: string; type: string;   // type is the human TYPE_LABEL, not the raw ChunkType
  page: number; title: string; text: string;
  relevance: number;               // 0–100 (floor 8)
}

interface Usage { model: string; inputTokens: number; outputTokens: number; costUsd: number }
```

### Tool schemas & Zod (the structured-output boundary)

Both the Anthropic tool `input_schema` **and** a parallel Zod schema live in
[src/lib/anthropic.ts](../src/lib/anthropic.ts):

- `submit_triage` tool input schema — `src/lib/anthropic.ts:34-153`
- `triageResultSchema` (Zod) — `src/lib/anthropic.ts:178-195`
- `find_parts` tool input schema — `src/lib/anthropic.ts:338-378`
- `findPartsSchema` (Zod) — `src/lib/anthropic.ts:389-401`

The model is **forced** to call the tool (`tool_choice: { type: "tool", name: ... }`),
the structured result is read from the `tool_use` block's `input`, and it is validated
with Zod. **No `JSON.parse` of model prose anywhere.**

> ⚠️ **If you add a field**, update all of these together: the tool `input_schema`, the
> Zod schema, the `TriageResult` interface, the DB schema (`schema.ts` + `schema.pg.ts`),
> and the API response.

---

## 6. AI core — `src/lib/anthropic.ts` + `src/lib/pricing.ts`

The single server-only boundary where the key is read and Claude is invoked.

### `runTriage(message, sources) → { result, usage }`  (`anthropic.ts:233-323`)

1. `model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL` (`"claude-sonnet-4-6"`).
2. `getClient()` reads `ANTHROPIC_API_KEY` (throws `TriageError('missing_key')` if absent)
   and memoizes a singleton `Anthropic` client.
3. Builds a numbered **KNOWLEDGE SOURCES** block (`sourcesBlock`, 1-based) and the user
   message.
4. `messages.create` with `max_tokens: 1536`, the triage system prompt, the single tool,
   and forced `tool_choice`.
5. Locates the `submit_triage` `tool_use` block (else `'no_tool_use'`); validates input
   with `triageResultSchema.safeParse` (else `'invalid_output'`).
6. **Grounding integrity** — `inRange(n) = integer && 1 ≤ n ≤ sources.length`:
   - `stripInvalid` deletes any out-of-range `[n]` marker from `reply`, `warranty.reason`,
     and the consumer-law `note`;
   - the final `citations` array is the **sorted unique union** of the model's declared
     (rounded, in-range) citations and the `[n]` markers actually present in the prose.
7. Returns `{ result, usage }`.

### `runFindParts(description, product, sources) → { result, usage }`  (`anthropic.ts:409-471`)

Same shape with `max_tokens: 1024`. **SKU grounding guard:** it extracts the set of SKUs
present in the source text and keeps only candidates whose `partNumber` (uppercased) is an
**exact whole-token member** of that set — deliberately *not* a substring match, so a
truncated SKU like `BT-4` can't pass for `BT-4S`. Candidates are sorted by confidence
desc; `needPhoto = model.needPhoto || grounded.length === 0`.

### System prompts (summarised faithfully)

- Use **only** the retrieved sources; never invent part numbers, durations, prices, or policy.
- Every claim cites a source `[n]`. Unanswered → say so plainly and route for human review.
- `consumerLawConsideration` is a **flag for human/legal review, never a legal conclusion**;
  it is kept separate from `warranty.status` (the express position).
- Reply opens exactly `"Hi there,"`, 60–130 words; if status is *Needs review*, ask for
  proof of purchase.

### Errors — `TriageError`  (`anthropic.ts:211-222`)

`kind ∈ { missing_key, no_tool_use, invalid_output, api_error }`; `status` is populated
only for an `Anthropic.APIError` (carries `err.status`). The routes map these to HTTP
codes (see [§9](#9-http-api)).

### Cost — `src/lib/pricing.ts`

`costUsd = inputTokens/1e6 * price.input + outputTokens/1e6 * price.output`, rounded to 6
decimals. Prices are **illustrative**, USD per million tokens:

| Model | input | output |
|---|---|---|
| `claude-opus-4-8` | $15 | $75 |
| `claude-sonnet-4-6` | $3 | $15 |
| `claude-haiku-4-5` | $1 | $5 |
| *unknown (default)* | $3 | $15 |

`priceFor` does an exact lookup, then a `startsWith` prefix match (tolerates dated suffixes
like `claude-haiku-4-5-20251001`), then falls back to the sonnet-equivalent default.

---

## 7. Retrieval — `src/lib/retrieval/*`

All callers depend only on the `Retriever` interface and obtain an implementation from
`getRetriever()`. Swapping retrieval is a **one-line change** at `index.ts:15`.

```ts
interface Retriever { retrieve(query: string, k: number): Promise<RetrievedChunk[]> }
interface RetrievedChunk { chunk: CorpusChunk; relevance: number /*0–100, floor 8*/; score: number }
```

### `KeywordRetriever` (TF-IDF, the PoC implementation)

- **Index built once** in the constructor over the seeded `CORPUS`. Each chunk is
  tokenized as `${title} ${product} ${type} ${text}`.
- **Tokenize**: lowercase → strip non-alphanumerics → drop stopwords & length-1 tokens →
  **synonym-expand** (a `SYN` map, e.g. `light → ignite/ignition/spark/...`,
  `rust → corrosion/...`). Applied at **both** index and query time.
- **Score**: for each unique query term in a doc, `(1 + log(tf)) * idf`, with smoothed
  IDF `log((n+1)/(df+0.5))`. Each query term counts at most once per doc.
- **Boosts**: ×1.6 if the product's leading name word (len > 3) appears in the query;
  +1.2 if the chunk is a warranty chunk and the query matches `/(warrant|cover|claim|guarantee|refund|years|year)/`.
- Filters `score > 0`, sorts desc, slices top-k, normalizes relevance to
  `max(8, round(score/max*100))` — **relevance never reaches 0**.

`VectorRetriever` is a **Phase-2 stub that throws**; the file documents the intended
pgvector + embeddings production design. It is never wired into the PoC.

### The two guarantees — `triage-retrieval.ts`

These wrap the bare retriever and are what the routes actually call.

**`retrieveForTriage(message, k)`** — the **warranty guarantee** (`triage-retrieval.ts:40-63`):
ranks the *whole* corpus, takes `base = top-k`, and **if** the message matches the broad
`WARRANTY_TRIGGER` regex (`warrant|cover|claim|refund|year|month|owned|bought|defect|faulty|broke|crack|rust|perforat|hole|leak|fail|stopped|...`),
force-appends any of the policy chunks **ids `[14, 15, 16, 17]`** not already present:

| id | content |
|---|---|
| 14 | coverage periods |
| 15 | exclusions |
| 16 | how to claim |
| 17 | statutory consumer-guarantees note |

> **Note:** the code force-includes **14–17**. `CLAUDE.md` describes the guarantee as
> "ids 14–16"; the extra **id 17** is the *only* source that grounds the
> `consumerLawConsideration` flag, and it does not surface lexically for a plainly-worded
> lapsed-major-failure, so the code guarantees it too. Treat 14–17 as the real set.

Forced-in chunks carry their message-relative relevance (floor 8) and `score: 0`, are
deduped against `base`, and are appended **after** it. Non-warranty messages get the plain
top-k untouched.

**`retrieveForParts(description, product, k)`** — the **parts-catalogue guarantee**: ranks
`"${product} ${description}"`, then force-appends every `type === 'parts'` chunk for any
product referenced in the base set (or named in the query), so SKUs are always grounded.

> ⚠️ `retrieveForTriage` is intentionally **not** re-exported from `retrieval/index.ts` —
> import it from `./triage-retrieval` to avoid a circular import.

---

## 8. Routing, sources & the corpus

### `applyRoutingOverride(result)` — deterministic safety net (`triage-policy.ts:27-53`)

Applied **after** the model returns; the response's `priority`/`queue`/`escalation` come
from this, never directly from the model. It escalates on **any** of three triggers
(reasons accumulate):

| Trigger | Reason string |
|---|---|
| `confidence < 0.6` (strict) | `Low model confidence (0.xx)` |
| `category === "Complaint"` | `Complaint — relationship risk` |
| `warranty.consumerLawConsideration.flag` | `Possible statutory consumer-guarantee consideration (human/legal review)` |

On escalation: `queue → "Escalations / Manager"`, and `priority` is bumped **to at least
High** (never lowering an existing High/Urgent). With no trigger, the model's own
priority/queue pass through and `escalation.escalated = false`.

### Sources & SKU extraction — `sources.ts`

- `toTriageSources` — maps `RetrievedChunk[]` → numbered `TriageSource[]` (1-based, human
  `TYPE_LABEL`, `relevance` copied through).
- `primaryProduct` — first source whose product isn't `"All products"`/`"Unknown"`,
  falling back to `sources[0]`, then `"Unknown"`.
- `extractSkus` — `SKU_RE = /[A-Z][A-Z0-9]*-[A-Z0-9]+/g` over uppercased text → a `Set`
  of exact SKU tokens (the whole-token grounding used by the parts finder).

### The knowledge corpus — `corpus.ts` (17 chunks)

`CorpusChunk { id, product, type, page, title, text }`, `type ∈ {troubleshooting, spec,
parts, care, warranty}`.

| ids | product |
|---|---|
| 1–4 | Drovers 4B Gas BBQ |
| 5–6 | Station Kitchen 1800 |
| 7–9 | Coalfield Kamado |
| 10–11 | Swagman Camp Stove |
| 12–13 | Skyline Patio Heater |
| 14–17 | All products (warranty policy) |

**Coverage periods (id 14, the warranty logic ground truth):** stainless
burners/cookbox/firebox = **5 yr**; cast-iron grates & flame tamers = 2 yr; ignition
systems/electrodes/batteries/electronics/rotisserie motors = **1 yr**;
hoses/regulators/knobs/wheels/thermometers = 1 yr; Coalfield ceramic = 3 yr; Swagman = 1 yr.

This is why the canonical checks hold:
- **Ignition fault at 14 months → Likely *not* covered** (ignition = 1-yr part).
- **Cookbox perforation at 3 years → Likely covered** (cookbox = 5-yr part; perforation is
  a structural defect, not cosmetic). Cosmetic issues (surface rust, tea-staining, paint,
  fading) are **excluded**.

`SAMPLES` provides 6 demo messages (Ignition, Rust, Camping, Parts, Complaint, Consumer law).

---

## 9. HTTP API

Both routes: `export const runtime = "nodejs"`, **POST only**, `TOP_K = 4`, identical
`TriageError → HTTP` mapping, and **resilient persistence** (a DB failure is
`console.error`'d, never propagated — a 200 does **not** guarantee the ticket was written).

### `POST /api/triage`

Request: `{ message: string }` (trimmed, 1–6000 chars).

| Status | Condition |
|---|---|
| **200** | success — returns `TriageResponse` |
| **400** | body isn't valid JSON, or Zod validation fails |
| **422** | zero sources retrieved (can't ground → route to a human) |
| **500** | `TriageError.kind === 'missing_key'`, or a non-`TriageError` throw |
| **502** | `api_error` (uses `err.status ?? 502`), or any other `TriageError` kind |

Pipeline: validate → `retrieveForTriage(message, 4)` → `toTriageSources` →
`runTriage` → `applyRoutingOverride` → `primaryProduct` → `insertTicket(kind:"triage", …)`
(best-effort) → respond. `priority`, `queue`, `escalation` come from the **override**;
everything else from the model `result`.

### `POST /api/parts`

Request: `{ description: string (1–6000), product?: string (≤120) }`.

| Status | Condition |
|---|---|
| **200** | success — returns `PartsResponse` |
| **200** | **zero sources** → returns `{ candidates: [], needPhoto: true, sources: [], usage: zeroed }` and **skips the Anthropic call** (differs from triage's 422) |
| **400 / 500 / 502** | same mapping as triage |

Parts rows persist with `category: "Parts request"`, `component: null`,
`queue: "Spare Parts"`, `warrantyStatus: "Not applicable"`, and the `FindPartsResult` in
the `partsResult` JSON column. There is **no** routing override for parts.

---

## 10. Persistence — `src/db/*`

One table, **`tickets`**, is the operations + spend + quality ledger. Every successful
triage *and* parts result is one row, discriminated by `kind` (`'triage' | 'parts'`).

### Notable columns (`schema.ts:12-51`)

| Column | Type (SQLite) | Meaning |
|---|---|---|
| `id` | integer PK autoinc | |
| `created_at` | integer (timestamp_ms) | `$defaultFn(() => new Date())` |
| `kind` | text, default `'triage'` | `'triage' | 'parts'` |
| `message`, `product`, `category` | text | `product` drives quality grouping |
| `component` | text, **nullable** | null for parts; drives DETECT |
| `priority`, `queue`, `summary` | text | |
| `confidence` | real, nullable | null for parts |
| `warranty_status`, `warranty_reason` | text | |
| `consumer_law_flag` | boolean | statutory flag (decision support, **not** a conclusion) |
| `consumer_law_note` | text | |
| `escalated` | boolean | routing-override outcome |
| `escalation_reasons` | **json** `string[]` | |
| `reply` | text | |
| `citations` | **json** `number[]` | |
| `sources` | **json** `TriageSource[]` | |
| `parts_result` | **json** `FindPartsResult`, nullable | null for triage |
| `model`, `input_tokens`, `output_tokens`, `cost_usd` | text/int/int/real | **always populated** spend ledger |

JSON columns are stored as JSON text in SQLite (`mode:'json'` + `$type<>`), and as `jsonb`
in the Postgres mapping (`schema.pg.ts`). Both files export identical `Ticket`/`NewTicket`
names so the app layer is driver-agnostic; only storage types differ.

### Client & migrations — `client.ts`

- `resolveUrl()` reads `DATABASE_URL`; a `postgres://` URL **throws** by default (the PoC
  is SQLite-only unless you do the documented driver swap), otherwise uses
  `SQLITE_PATH ?? './warranty.db'` prefixed with `file:`.
- `db` is cached on `globalThis` across hot reloads.
- `ensureMigrated()` runs the `./drizzle` migrations **once per process** (memoized);
  every query awaits it first — so `npm run dev` needs no manual migrate step.

### Queries — `queries.ts`

- `insertTicket(NewTicket) → Ticket` — the write path (both kinds).
- `getDashboardData() → DashboardData` — a single **in-memory** aggregation over all rows
  (no SQL `GROUP BY`; fine at PoC scale). Computes counts, **spend totals**, per-category /
  per-component / per-warranty-status tallies, an over-time day series, top products,
  `deflectionEligiblePct` (triage rows that are `!escalated && confidence ≥ 0.6 &&
  category ∈ {Troubleshooting, Product info, Parts request}`), escalation/consumer-law
  counts, the **`earlyWarnings`** from `computeFaultSignals`, and the 12 most recent tickets.

> ⚠️ `schema.ts` imports `triage-types` with a **relative** path (`../lib/triage-types`),
> not the `@/*` alias, because `drizzle-kit` can't resolve the alias. Keep it relative.

---

## 11. Quality intelligence — `src/lib/quality.ts` (DETECT)

A **pure, deterministic** recurring-fault Early Warning engine.

```ts
computeFaultSignals(tickets: FaultTicket[], opts?: FaultSignalOptions): EarlyWarning[]
// FaultTicket = { product, component: string | null, createdAt: Date }
```

**Determinism:** `opts.nowMs` is injected (defaults to `Date.now()` only when omitted) so
the function is unit-testable; there is no other clock read and **no randomness**.

**Algorithm** (`quality.ts:66-117`):

1. Keep only tickets with a non-null `component` (parts rows are excluded). `allTotal = 0 → []`.
2. **Baseline**: tally all history by `(product, component)`.
3. **Recent window**: `cutoff = nowMs − windowDays·DAY`; keep `createdAt ≥ cutoff`, sort
   newest-first, take at most `windowCount`. `recentTotal = 0 → []`.
4. For each recent group with `count ≥ minRecentCount`:
   `recentShare = count/recentTotal`, `baselineShare = baselineCount/allTotal`,
   `lift = recentShare/baselineShare` (`Infinity` if baseline is 0).
5. **Flag** iff `recentShare > baselineShare · ratio` (strict).
6. Sort by `recentCount` desc, then `lift` desc.

**Defaults:** `windowCount=30`, `windowDays=14`, `minRecentCount=3`, `ratio=1.5`,
`DAY_MS=86_400_000`.

**Output `EarlyWarning`:** `{ product, component, recentCount, recentShare, baselineShare,
lift }`. There are **no discrete severity tiers** — magnitude is the continuous `lift`. The
seed script deliberately plants a *Drovers 4B / Ignition* cluster so `/dashboard` trips a
warning out of the box.

---

## 12. Frontend — `src/app/*`, `src/components/*`

- **Server components:** `layout.tsx`, `page.tsx` (home), `dashboard/page.tsx`,
  `SiteHeader`, `HowItWorks`. The **dashboard is the only DB-reading page**
  (`async`, `dynamic = "force-dynamic"`, `runtime = "nodejs"`, `await getDashboardData()`).
- **`"use client"` (exactly three):** `ServiceConsole` (tab container), `TriageConsole`,
  `PartsFinder`. They POST JSON to the API and render the typed response — the only client
  text-parsing is splitting prose on `/(\[\d+\])/g` to make **clickable citation chips**
  that scroll to and highlight the matching `src-${n}` source card.
- The consoles surface the **escalation banner**, the **warranty badge** + reason, the
  **consumer-law callout** (always labelled "decision support · not a legal determination"),
  the drafted reply (with a Copy button that strips `[n]` markers), the retrieved sources
  with relevance bars, and **model usage/cost**. The UI's confidence classes use the same
  `0.6 / 0.8` thresholds as the server.
- **Theme:** Tailwind v4 CSS-first (`@import "tailwindcss"` at the top of `globals.css`).
  Fonts via `next/font` → `--disp` (Fraunces), `--sans` (IBM Plex Sans), `--mono` (IBM
  Plex Mono).

> ⚠️ The `--ember*` token names are **misleading**: they resolve to `#ffffff` — the live
> theme is a **monochrome black-and-white** editorial dark theme. The ember-orange gradient
> survives only inside the `SiteHeader` logo SVG. A final `border-radius: 0 !important`
> block forces square corners.

The brand is fictional and disclosed: a header pill plus the home footer disclaimer
*"Ironbark Outdoor Co. is a fictional brand; products, part numbers and warranty terms are
illustrative."*

---

## 13. Security & correctness invariants

These mirror `CLAUDE.md`'s non-negotiables — do not regress them.

1. **Key is server-only.** `anthropic.ts`, `db/client.ts`, and `db/queries.ts` all begin
   with `import "server-only"`. The key is `process.env.ANTHROPIC_API_KEY`, never
   `NEXT_PUBLIC_*`, never imported from a `"use client"` component, never sent to the browser.
2. **Forced tool-use, not string parsing.** `tool_choice` forces the tool; the result is
   read from `tool_use.input` and Zod-validated.
3. **Grounded only on retrieved sources**, every claim cites `[n]`, out-of-range markers
   are stripped, and the warranty policy chunks are force-included for any plausible
   warranty/defect message.
4. **Retrieval stays behind the `Retriever` interface**; `VectorRetriever` is a stub.
5. **Cost is always tracked** (`inputTokens`, `outputTokens`, `costUsd` on every row).
6. **Routing override is server-side and deterministic** and the model can't bypass it.
7. **No legal determinations** — `consumerLawConsideration` is a flag for human review.
8. **Parts SKUs are grounded** by exact whole-token membership; vague → `needPhoto`.
9. **`component` drives quality intelligence**; `computeFaultSignals` stays pure.
10. **`npm run typecheck` and `npm run test` must stay green** (strict TS).

---

## 14. Configuration & environment

Copy `.env.example` → `.env.local`. **No variable may be prefixed `NEXT_PUBLIC_`.**

| Var | Required | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | **yes** | Server-only key for the model calls |
| `ANTHROPIC_MODEL` | no | Override the default `claude-sonnet-4-6` |
| `SQLITE_PATH` | no | libsql DB path (default `./warranty.db`) |
| `DATABASE_URL` | no | libsql URL; a `postgres://` URL is rejected by default |
| `BASE_URL` | no | Target for the smoke scripts (default `http://localhost:3000`) |

`next.config.ts`: `devIndicators: false`; `turbopack.root = process.cwd()` (avoids a stray
parent lockfile mis-rooting Turbopack); `serverExternalPackages: ["@libsql/client",
"libsql"]` (native NAPI binding must stay external to the server bundle). `tsconfig.json`:
`strict`, ES2022, bundler resolution, `@/* → ./src/*`. `vitest.config.ts`: node env,
`src/**/*.test.ts`, mirrors the `@` alias.

---

## 15. Build, test, run

```bash
npm install
cp .env.example .env.local          # then add ANTHROPIC_API_KEY

npm run typecheck && npm run test    # must pass (strict TS + Vitest)
npm run build                        # production build
npm run dev                          # dev server (default :3000)

npm run seed                         # ~30 deterministic tickets (+ an Early-Warning cluster)
node scripts/smoke.mjs               # 5 samples + 2 edge cases vs live /api/triage
node scripts/smoke-parts.mjs         # 3 cases vs live /api/parts
```

**Smoke assertions** (require a running server + valid key):
- triage: Ignition → *Likely not covered*; Rust → *Likely covered*; the consumer-law case
  sets `consumerLawConsideration.flag === true` **and** `escalation.escalated === true`;
  every returned citation must exist in `sources`.
- parts: Coalfield → `CF-DEF`, `CF-GSK`; Drovers → `BT-4S`; a vague query → `needPhoto: true`.

### Windows / Turbopack gotcha
On Windows, `next dev` can 500 on any DB-touching API route with a Turbopack
*"failed to create junction point … `@libsql/client` … directory is not empty (os error
145)"*. Fix: stop the server, delete `.next`, restart. (A production build via `next build`
+ `next start` is unaffected.)

---

## 16. Out of scope (Phase 2 — do not build unless asked)

Auth, real email/helpdesk integration (Front/Zendesk), Microsoft 365 / ERP connectors, a
vector DB / embeddings (`VectorRetriever` stays a stub), multi-tenant, and live
warranty-record / purchase-date lookups.

---

*Generated from a full read of the source. File:line references point at the code as of
the current `main`.*
