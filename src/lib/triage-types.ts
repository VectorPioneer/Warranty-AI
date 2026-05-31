/**
 * Shared triage contracts — the single source of truth for the enums and shapes
 * used by the Anthropic tool schema, server-side Zod validation, the API
 * response, persistence, and the client UI. Pure types/data only: NO server-only
 * imports and NO SDK imports, so this file is safe to import from client code.
 */

export const CATEGORIES = [
  "Warranty claim",
  "Troubleshooting",
  "Parts request",
  "Product info",
  "Complaint",
  "Other",
] as const;

export const PRIORITIES = ["Urgent", "High", "Normal", "Low"] as const;

export const QUEUES = [
  "Warranty Team",
  "Technical Support",
  "Spare Parts",
  "General Enquiries",
  "Escalations / Manager",
] as const;

export const WARRANTY_STATUSES = [
  "Likely covered",
  "Likely not covered",
  "Needs review",
  "Not applicable",
] as const;

/** Faulty component — drives the quality-intelligence (DETECT) signal. */
export const COMPONENTS = [
  "Ignition",
  "Burner/Cookbox",
  "Regulator/Gas",
  "Ceramic",
  "Finish/Cosmetic",
  "Grates/Tamers",
  "Electronics/Motor",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Queue = (typeof QUEUES)[number];
export type WarrantyStatus = (typeof WARRANTY_STATUSES)[number];
export type Component = (typeof COMPONENTS)[number];

/**
 * A flag (NOT a legal conclusion) that statutory consumer-guarantee rights may
 * apply even where the express warranty has lapsed or excludes the issue.
 */
export interface ConsumerLawConsideration {
  flag: boolean;
  note: string;
}

export interface WarrantyDetermination {
  /** The stated (express) warranty position. */
  status: WarrantyStatus;
  reason: string;
  consumerLawConsideration: ConsumerLawConsideration;
}

/** The structured result the model produces via the `submit_triage` tool. */
export interface TriageResult {
  category: Category;
  component: Component;
  priority: Priority;
  queue: Queue;
  summary: string;
  /** The model's confidence in its own assessment, 0–1. */
  confidence: number;
  warranty: WarrantyDetermination;
  reply: string;
  citations: number[];
}

/** Server-side routing override outcome (applied after the model returns). */
export interface Escalation {
  escalated: boolean;
  reasons: string[];
}

/** A retrieved source, flattened for the API response + UI. */
export interface TriageSource {
  number: number;
  product: string;
  type: string;
  page: number;
  title: string;
  text: string;
  relevance: number;
}

/** Token usage + computed cost for the triage call (the spend ledger entry). */
export interface Usage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

/** Full POST /api/triage response. */
export interface TriageResponse extends TriageResult {
  escalation: Escalation;
  sources: TriageSource[];
  usage: Usage;
}

// ── Parts finder (Capability 2) ─────────────────────────────────────────────

/** A candidate replacement part, grounded in the parts sources. */
export interface PartCandidate {
  partNumber: string;
  name: string;
  product: string;
  page: number;
  /** The model's confidence this is the right SKU, 0–1. */
  confidence: number;
  note: string;
}

/** The structured result the model produces via the `find_parts` tool. */
export interface FindPartsResult {
  candidates: PartCandidate[];
  /** True when nothing is confident → ask the customer for a photo. */
  needPhoto: boolean;
}

/** Full POST /api/parts response. */
export interface PartsResponse extends FindPartsResult {
  sources: TriageSource[];
  usage: Usage;
}
