import { pgTable, serial, text, integer, boolean, doublePrecision, jsonb, timestamp } from "drizzle-orm/pg-core";
import type { FindPartsResult, TriageSource } from "../lib/triage-types";

/**
 * PRODUCTION PERSISTENCE PLUGS IN HERE — the Postgres mapping of the `tickets`
 * table. The PoC defaults to SQLite/libsql (see `schema.ts`); this file shows the
 * 1:1 driver-agnostic equivalent so swapping is mechanical:
 *
 *   1. Install a Postgres driver:  npm i postgres
 *   2. In `client.ts`, swap the libsql client for:
 *        import { drizzle } from "drizzle-orm/postgres-js";
 *        import postgres from "postgres";
 *        export const db = drizzle(postgres(process.env.DATABASE_URL!), { schema });
 *      importing `* as schema from "./schema.pg"`.
 *   3. In `drizzle.config.ts`, set dialect: "postgresql", schema: "./src/db/schema.pg.ts".
 *   4. Run `npm run db:generate && npm run db:migrate` against your DATABASE_URL.
 *
 * The column names and app-level types are identical to the SQLite schema; only
 * the storage types change (jsonb vs JSON-text, timestamptz vs integer ms, serial
 * vs autoincrement). Nothing else in the app needs to change.
 */
export const tickets = pgTable("tickets", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  kind: text("kind").notNull().default("triage"),
  message: text("message").notNull(),
  product: text("product").notNull().default("Unknown"),
  category: text("category").notNull(),
  component: text("component"),
  priority: text("priority").notNull(),
  queue: text("queue").notNull(),
  summary: text("summary").notNull(),
  confidence: doublePrecision("confidence"),
  warrantyStatus: text("warranty_status").notNull(),
  warrantyReason: text("warranty_reason").notNull().default(""),
  consumerLawFlag: boolean("consumer_law_flag").notNull().default(false),
  consumerLawNote: text("consumer_law_note").notNull().default(""),
  escalated: boolean("escalated").notNull().default(false),
  escalationReasons: jsonb("escalation_reasons").$type<string[]>().notNull().default([]),
  reply: text("reply").notNull().default(""),
  citations: jsonb("citations").$type<number[]>().notNull().default([]),
  sources: jsonb("sources").$type<TriageSource[]>().notNull().default([]),
  partsResult: jsonb("parts_result").$type<FindPartsResult>(),
  model: text("model").notNull(),
  inputTokens: integer("input_tokens").notNull(),
  outputTokens: integer("output_tokens").notNull(),
  costUsd: doublePrecision("cost_usd").notNull(),
});

export type Ticket = typeof tickets.$inferSelect;
export type NewTicket = typeof tickets.$inferInsert;
