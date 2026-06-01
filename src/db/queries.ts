import "server-only";

import { desc } from "drizzle-orm";

import { db, ensureMigrated } from "./client";
import { tickets, type NewTicket, type Ticket } from "./schema";
import { computeFaultSignals, type EarlyWarning } from "@/lib/quality";

/** Insert one ticket (triage or parts) and return the stored row. */
export async function insertTicket(data: NewTicket): Promise<Ticket> {
  await ensureMigrated();
  const [row] = await db.insert(tickets).values(data).returning();
  return row!;
}

/** All tickets, newest first. */
export async function getAllTickets(): Promise<Ticket[]> {
  await ensureMigrated();
  return db.select().from(tickets).orderBy(desc(tickets.createdAt));
}

// ── Dashboard aggregation ───────────────────────────────────────────────────

export interface CountBucket {
  label: string;
  count: number;
}
export interface DayBucket {
  date: string; // YYYY-MM-DD
  count: number;
  costUsd: number;
}
export interface ProductVolume {
  product: string;
  count: number;
}

export interface DashboardData {
  totalTickets: number;
  triageCount: number;
  partsCount: number;
  totalCostUsd: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  deflectionEligiblePct: number;
  deflectionEligibleCount: number;
  escalatedCount: number;
  consumerLawFlagCount: number;
  byCategory: CountBucket[];
  byComponent: CountBucket[];
  byWarrantyStatus: CountBucket[];
  overTime: DayBucket[];
  topProducts: ProductVolume[];
  earlyWarnings: EarlyWarning[];
  recentTickets: Ticket[];
}

/** Categories whose grounded answer an agent could typically send with minimal edits. */
const DEFLECTABLE = new Set(["Troubleshooting", "Product info", "Parts request"]);

function tally(values: string[]): CountBucket[] {
  const map = new Map<string, number>();
  for (const v of values) map.set(v, (map.get(v) ?? 0) + 1);
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Compute everything the operations + quality dashboard needs from the tickets table. */
export async function getDashboardData(): Promise<DashboardData> {
  const rows = await getAllTickets();
  const triage = rows.filter((r) => r.kind === "triage");

  const totalCostUsd = rows.reduce((s, r) => s + r.costUsd, 0);
  const totalInputTokens = rows.reduce((s, r) => s + r.inputTokens, 0);
  const totalOutputTokens = rows.reduce((s, r) => s + r.outputTokens, 0);

  const byCategory = tally(rows.map((r) => r.category));
  const byComponent = tally(
    triage.flatMap((r) => (r.component ? [r.component] : [])),
  );
  const byWarrantyStatus = tally(triage.map((r) => r.warrantyStatus));

  // Tickets + spend over time, oldest day first.
  const dayMap = new Map<string, { count: number; costUsd: number }>();
  for (const r of rows) {
    const k = dayKey(r.createdAt);
    const cur = dayMap.get(k) ?? { count: 0, costUsd: 0 };
    cur.count += 1;
    cur.costUsd += r.costUsd;
    dayMap.set(k, cur);
  }
  const overTime: DayBucket[] = [...dayMap.entries()]
    .map(([date, v]) => ({ date, ...v }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Top products by issue volume (triage rows; skip generic placeholders).
  const topProducts = tally(triage.map((r) => r.product))
    .filter((b) => b.label !== "Unknown" && b.label !== "All products")
    .map((b) => ({ product: b.label, count: b.count }))
    .slice(0, 8);

  // Deflection-eligible: high-confidence, not escalated, informational category.
  const deflectable = triage.filter(
    (r) => !r.escalated && (r.confidence ?? 0) >= 0.6 && DEFLECTABLE.has(r.category),
  ).length;
  const deflectionEligiblePct = triage.length > 0 ? (deflectable / triage.length) * 100 : 0;

  // Early Warning: recurring (product, component) clusters in the recent window.
  const earlyWarnings = computeFaultSignals(
    triage.map((r) => ({ product: r.product, component: r.component, createdAt: r.createdAt })),
  );

  return {
    totalTickets: rows.length,
    triageCount: triage.length,
    partsCount: rows.length - triage.length,
    totalCostUsd,
    totalInputTokens,
    totalOutputTokens,
    deflectionEligiblePct,
    deflectionEligibleCount: deflectable,
    escalatedCount: triage.filter((r) => r.escalated).length,
    consumerLawFlagCount: triage.filter((r) => r.consumerLawFlag).length,
    byCategory,
    byComponent,
    byWarrantyStatus,
    overTime,
    topProducts,
    earlyWarnings,
    recentTickets: rows.slice(0, 12),
  };
}
