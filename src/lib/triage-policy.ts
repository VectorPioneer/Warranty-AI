import type { Escalation, Priority, Queue, TriageResult } from "@/lib/triage-types";

/**
 * Server-side routing override, applied AFTER the model returns. This is the
 * deterministic safety net: certain conditions must escalate to a human manager
 * regardless of what the model proposed.
 *
 *   • low confidence (< 0.6) — the model is unsure, a human should look;
 *   • a Complaint — relationship/reputation risk, handle with care;
 *   • a consumer-guarantee flag — possible statutory consideration, needs human/legal review.
 *
 * The reasons are surfaced in the UI so the override is never a black box.
 */

export const CONFIDENCE_ESCALATION_THRESHOLD = 0.6;

const PRIORITY_RANK: Record<Priority, number> = { Low: 0, Normal: 1, High: 2, Urgent: 3 };
const ESCALATION_QUEUE: Queue = "Escalations / Manager";

export interface RoutedTriage {
  priority: Priority;
  queue: Queue;
  escalation: Escalation;
}

/** Compute the final priority/queue + escalation reasons from a model triage result. */
export function applyRoutingOverride(result: TriageResult): RoutedTriage {
  const reasons: string[] = [];

  if (result.confidence < CONFIDENCE_ESCALATION_THRESHOLD) {
    reasons.push(`Low model confidence (${result.confidence.toFixed(2)})`);
  }
  if (result.category === "Complaint") {
    reasons.push("Complaint — relationship risk");
  }
  if (result.warranty.consumerLawConsideration.flag) {
    reasons.push("Possible statutory consumer-guarantee consideration (human/legal review)");
  }

  if (reasons.length === 0) {
    return { priority: result.priority, queue: result.queue, escalation: { escalated: false, reasons } };
  }

  // Escalate: bump priority up to at least High, and route to the manager queue.
  const priority: Priority =
    PRIORITY_RANK[result.priority] >= PRIORITY_RANK.High ? result.priority : "High";

  return {
    priority,
    queue: ESCALATION_QUEUE,
    escalation: { escalated: true, reasons },
  };
}
