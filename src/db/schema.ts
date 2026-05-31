import { sqliteTable, integer, text, real } from "drizzle-orm/sqlite-core";
import type { FindPartsResult, TriageSource } from "../lib/triage-types";

/**
 * `tickets` — one row per successful triage (the operations + spend ledger).
 *
 * This is the SQLite schema (the zero-setup default driver). The shape is kept
 * deliberately driver-agnostic: see `schema.pg.ts` for the 1:1 Postgres mapping
 * (jsonb / timestamptz / serial). Only the column *types* differ between drivers;
 * the columns, names and app-level types are identical.
 */
export const tickets = sqliteTable("tickets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  // "triage" | "parts" — every triage and parts result is logged here.
  kind: text("kind").notNull().default("triage"),
  message: text("message").notNull(),
  // Primary product the ticket concerns (drives quality intelligence grouping).
  product: text("product").notNull().default("Unknown"),
  category: text("category").notNull(),
  // Faulty component — nullable for parts rows; drives the DETECT fault signal.
  component: text("component"),
  priority: text("priority").notNull(),
  queue: text("queue").notNull(),
  summary: text("summary").notNull(),
  // Model self-confidence 0–1 (nullable for parts rows).
  confidence: real("confidence"),
  warrantyStatus: text("warranty_status").notNull(),
  warrantyReason: text("warranty_reason").notNull().default(""),
  // Statutory consumer-guarantee flag (decision support, not a legal conclusion).
  consumerLawFlag: integer("consumer_law_flag", { mode: "boolean" }).notNull().default(false),
  consumerLawNote: text("consumer_law_note").notNull().default(""),
  // Server-side routing override outcome.
  escalated: integer("escalated", { mode: "boolean" }).notNull().default(false),
  escalationReasons: text("escalation_reasons", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  reply: text("reply").notNull().default(""),
  // jsonb-equivalent: stored as JSON text in SQLite, typed at the app layer.
  citations: text("citations", { mode: "json" }).$type<number[]>().notNull().default([]),
  sources: text("sources", { mode: "json" }).$type<TriageSource[]>().notNull().default([]),
  // Parts-finder payload (null for triage rows).
  partsResult: text("parts_result", { mode: "json" }).$type<FindPartsResult>(),
  model: text("model").notNull(),
  inputTokens: integer("input_tokens").notNull(),
  outputTokens: integer("output_tokens").notNull(),
  costUsd: real("cost_usd").notNull(),
});

export type Ticket = typeof tickets.$inferSelect;
export type NewTicket = typeof tickets.$inferInsert;
