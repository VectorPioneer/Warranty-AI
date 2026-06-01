#!/usr/bin/env node
/**
 * Seed ~30 realistic historical tickets so the quality-intelligence dashboard has
 * something to show on first run — including a deliberate recent cluster of
 * "Drovers 4B Gas BBQ / Ignition" failures that trips an Early Warning.
 *
 *   npm run seed           (clears the tickets table, then inserts the seed set)
 *
 * Targets the SAME database the app uses (resolves env the same way as src/db/client.ts):
 *   • local SQLite file by default (SQLITE_PATH, no auth), or
 *   • a remote libsql database such as Turso (DATABASE_URL=libsql://… plus
 *     LIBSQL_AUTH_TOKEN / TURSO_AUTH_TOKEN) — so you can seed the deployed DB once.
 * Runs directly against libsql (no Next server needed). Idempotent: it migrates,
 * clears the table, then re-inserts the deterministic seed set.
 */
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

// Resolve the DB connection the same way the app does (src/db/client.ts).
const REMOTE_LIBSQL = /^(libsql|wss?|https?):\/\//i;
const dbUrl = process.env.DATABASE_URL;
if (dbUrl && /^postgres(ql)?:\/\//i.test(dbUrl)) {
  throw new Error("Seed targets the libsql driver; set a libsql:// (Turso) or file: DATABASE_URL.");
}
let clientConfig, url;
if (dbUrl) {
  url = dbUrl;
  const authToken = process.env.LIBSQL_AUTH_TOKEN ?? process.env.TURSO_AUTH_TOKEN;
  clientConfig = REMOTE_LIBSQL.test(dbUrl) ? { url, authToken } : { url };
} else {
  const SQLITE_PATH = process.env.SQLITE_PATH ?? "./warranty.db";
  url = SQLITE_PATH.startsWith("file:") ? SQLITE_PATH : `file:${SQLITE_PATH}`;
  clientConfig = { url };
}
const db = createClient(clientConfig);

// Apply migrations the SAME way the app does (records Drizzle's migration tracker),
// so the app's runtime auto-migrate is a consistent no-op afterwards.
await migrate(drizzle(db), { migrationsFolder: "drizzle" });

await db.execute("DELETE FROM tickets");

const DAY = 86_400_000;
const now = Date.now();
const MODEL = "claude-sonnet-4-6";

// Deterministic-ish token/cost figures (Sonnet 4.6: $3/$15 per Mtok).
function cost(inTok, outTok) {
  return Math.round(((inTok / 1e6) * 3 + (outTok / 1e6) * 15) * 1e6) / 1e6;
}

let n = 0;
async function add(daysAgo, t) {
  const inTok = t.inTok ?? 1600 + ((n * 137) % 900);
  const outTok = t.outTok ?? 230 + ((n * 53) % 160);
  n += 1;
  await db.execute({
    sql: `INSERT INTO tickets
      (created_at, kind, message, product, category, component, priority, queue, summary,
       confidence, warranty_status, warranty_reason, consumer_law_flag, consumer_law_note,
       escalated, escalation_reasons, reply, citations, sources, parts_result,
       model, input_tokens, output_tokens, cost_usd)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    args: [
      Math.round(now - daysAgo * DAY - ((n * 97) % 1000) * 1000),
      "triage",
      t.message ?? t.summary,
      t.product,
      t.category,
      t.component,
      t.priority ?? "Normal",
      t.queue ?? "Technical Support",
      t.summary,
      t.confidence ?? 0.8,
      t.warrantyStatus ?? "Not applicable",
      t.warrantyReason ?? "",
      t.consumerLawFlag ? 1 : 0,
      t.consumerLawNote ?? "",
      t.escalated ? 1 : 0,
      JSON.stringify(t.escalationReasons ?? []),
      t.reply ?? "",
      JSON.stringify([]),
      JSON.stringify([]),
      null,
      MODEL,
      inTok,
      outTok,
      cost(inTok, outTok),
    ],
  });
}

const DROVERS = "Drovers 4B Gas BBQ";
const STATION = "Station Kitchen 1800";
const COALFIELD = "Coalfield Kamado";
const SWAGMAN = "Swagman Camp Stove";
const SKYLINE = "Skyline Patio Heater";

// ── Recent window (last 14 days): a clear Drovers 4B / Ignition cluster ──────
const ignition = (d) => ({
  product: DROVERS,
  category: "Troubleshooting",
  component: "Ignition",
  queue: "Technical Support",
  warrantyStatus: "Needs review",
  warrantyReason: "Ignition systems carry a 1-year warranty [1]; need the purchase date to confirm.",
  confidence: 0.82,
  summary: "Drovers 4B igniter clicks on all burners but none light.",
  message: "My Drovers 4B igniter clicks but the burners won't light anymore.",
});
await add(1, ignition());
await add(2, ignition());
await add(4, ignition());
await add(6, ignition());
await add(9, ignition());
await add(12, { ...ignition(), confidence: 0.58, escalated: true, escalationReasons: ["Low model confidence (0.58)"], priority: "High", queue: "Escalations / Manager" });

// other recent tickets (variety so the cluster stands out)
await add(3, { product: STATION, category: "Warranty claim", component: "Burner/Cookbox", queue: "Warranty Team", priority: "High", warrantyStatus: "Likely covered", warrantyReason: "Stainless burners/cookbox carry 5 years; perforation is a defect [1].", confidence: 0.88, summary: "Station Kitchen burner tubes perforated at ~3 years." });
await add(5, { product: COALFIELD, category: "Troubleshooting", component: "Ceramic", warrantyStatus: "Needs review", confidence: 0.74, summary: "Coalfield won't hold temperature; suspected gasket." });
await add(7, { product: SWAGMAN, category: "Troubleshooting", component: "Regulator/Gas", warrantyStatus: "Not applicable", confidence: 0.8, summary: "Swagman flame won't turn down to simmer." });
await add(8, { product: SKYLINE, category: "Troubleshooting", component: "Electronics/Motor", warrantyStatus: "Not applicable", confidence: 0.79, summary: "Skyline flame lights then goes out after a few seconds." });
await add(10, { product: DROVERS, category: "Complaint", component: "Finish/Cosmetic", queue: "Escalations / Manager", priority: "High", escalated: true, escalationReasons: ["Complaint — relationship risk"], warrantyStatus: "Likely not covered", warrantyReason: "Surface rust and paint are cosmetic and excluded [2].", confidence: 0.7, summary: "Angry customer: hood rusting and paint peeling after two years." });
await add(11, { product: STATION, category: "Parts request", component: "Other", queue: "Spare Parts", warrantyStatus: "Not applicable", confidence: 0.85, summary: "Customer wants the natural-gas conversion kit part number." });
await add(13, { product: COALFIELD, category: "Product info", component: "Other", queue: "General Enquiries", warrantyStatus: "Not applicable", confidence: 0.9, summary: "Which charcoal is recommended for the Coalfield kamado?" });

// ── Older history (16–58 days): varied, dilutes the baseline ────────────────
await add(40, { ...ignition(), summary: "Older Drovers ignition fault." });
await add(18, { product: STATION, category: "Warranty claim", component: "Burner/Cookbox", queue: "Escalations / Manager", priority: "High", escalated: true, escalationReasons: ["Possible statutory consumer-guarantee consideration (human/legal review)"], warrantyStatus: "Likely not covered", warrantyReason: "The 5-year stainless cover has lapsed at ~6 years, so the express warranty does not apply [1].", confidence: 0.8, consumerLawFlag: true, consumerLawNote: "A major component failed sooner than a consumer could reasonably expect — flag for human/legal review, not a legal conclusion [4].", summary: "Cookbox perforated at ~6 years, just outside the stated warranty." });
await add(20, { product: COALFIELD, category: "Parts request", component: "Other", queue: "Spare Parts", warrantyStatus: "Not applicable", confidence: 0.83, summary: "Heat deflector stone and lid gasket part numbers requested." });
await add(22, { product: SWAGMAN, category: "Troubleshooting", component: "Regulator/Gas", warrantyStatus: "Not applicable", confidence: 0.81, summary: "Swagman simmer control poor on screw-on canister." });
await add(24, { product: SKYLINE, category: "Troubleshooting", component: "Electronics/Motor", warrantyStatus: "Not applicable", confidence: 0.77, summary: "Skyline thermocouple needs longer hold-in time." });
await add(26, { product: DROVERS, category: "Troubleshooting", component: "Regulator/Gas", warrantyStatus: "Not applicable", confidence: 0.8, summary: "Drovers low yellow flame — regulator bypass reset." });
await add(28, { product: STATION, category: "Complaint", component: "Finish/Cosmetic", queue: "Escalations / Manager", priority: "High", escalated: true, escalationReasons: ["Complaint — relationship risk"], warrantyStatus: "Likely not covered", warrantyReason: "Tea-staining is cosmetic and excluded [2].", confidence: 0.72, summary: "Coastal customer unhappy about surface staining." });
await add(30, { product: COALFIELD, category: "Warranty claim", component: "Ceramic", queue: "Warranty Team", warrantyStatus: "Needs review", confidence: 0.69, summary: "Hairline crazing vs structural crack on ceramic body." });
await add(33, { product: DROVERS, category: "Parts request", component: "Grates/Tamers", queue: "Spare Parts", warrantyStatus: "Not applicable", confidence: 0.84, summary: "Replacement flame tamers and cast-iron grate requested." });
await add(36, { product: SWAGMAN, category: "Product info", component: "Other", queue: "General Enquiries", warrantyStatus: "Not applicable", confidence: 0.9, summary: "Does the Swagman run on a refillable LPG cylinder?" });
await add(38, { product: SKYLINE, category: "Troubleshooting", component: "Regulator/Gas", warrantyStatus: "Not applicable", confidence: 0.78, summary: "Skyline ODS shutting off in enclosed space (working as intended)." });
await add(42, { product: STATION, category: "Troubleshooting", component: "Burner/Cookbox", warrantyStatus: "Not applicable", confidence: 0.8, summary: "Surface rust wipe-back guidance for Station Kitchen." });
await add(45, { product: DROVERS, category: "Troubleshooting", component: "Grates/Tamers", warrantyStatus: "Not applicable", confidence: 0.82, summary: "Uneven heat traced to blocked venturi, not a fault." });
await add(48, { product: COALFIELD, category: "Product info", component: "Other", queue: "General Enquiries", warrantyStatus: "Not applicable", confidence: 0.9, summary: "Care advice for ceramic crazing on the Coalfield." });
await add(51, { product: SWAGMAN, category: "Warranty claim", component: "Electronics/Motor", queue: "Warranty Team", warrantyStatus: "Needs review", confidence: 0.71, summary: "Swagman piezo ignition intermittent within 1-year cover." });
await add(54, { product: SKYLINE, category: "Complaint", component: "Finish/Cosmetic", queue: "Escalations / Manager", priority: "High", escalated: true, escalationReasons: ["Complaint — relationship risk"], warrantyStatus: "Likely not covered", confidence: 0.73, summary: "Patio heater powder-coat fading after a season outdoors." });
await add(58, { product: STATION, category: "Parts request", component: "Other", queue: "Spare Parts", warrantyStatus: "Not applicable", confidence: 0.85, summary: "Lockable cabinet handle replacement enquiry." });

const { rows } = await db.execute("SELECT COUNT(*) AS c FROM tickets");
console.log(`✓ seeded ${rows[0].c} tickets into ${url}`);
console.log("  → recent Drovers 4B / Ignition cluster should raise an Early Warning on /dashboard");
