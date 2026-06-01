/**
 * Estimated-impact model for the dashboard — turns the count of auto-handled
 * (deflection-eligible) tickets into agent-time and labour-cost saved, so the
 * value is legible to a non-technical buyer right next to the actual AI spend.
 *
 * IMPORTANT: the ticket COUNT is real (from the tickets ledger). The two numbers
 * below are ILLUSTRATIVE planning assumptions (labelled as such in the UI), not
 * measured values — tune them for a given client in this one place.
 *
 * Pure and dependency-free (client-safe): no model calls, no DB, no server-only.
 */

/** The one place to tune the impact assumptions. */
export const IMPACT_ASSUMPTIONS = {
  /** Average agent handling time saved per auto-handled ticket (minutes). */
  minutesPerTicket: 8,
  /** Fully-loaded agent labour cost (USD per hour). */
  agentHourly: 45,
} as const;

export interface ImpactEstimate {
  autoHandled: number;
  minutesSaved: number;
  hoursSaved: number;
  labourSavedUsd: number;
  minutesPerTicket: number;
  agentHourly: number;
}

/** Pure: estimate agent-time + labour saved from the count of auto-handled tickets. */
export function estimateImpact(
  autoHandled: number,
  assumptions: { minutesPerTicket: number; agentHourly: number } = IMPACT_ASSUMPTIONS,
): ImpactEstimate {
  const safeCount = Math.max(0, Math.floor(autoHandled));
  const minutesSaved = safeCount * assumptions.minutesPerTicket;
  const hoursSaved = minutesSaved / 60;
  const labourSavedUsd = hoursSaved * assumptions.agentHourly;
  return {
    autoHandled: safeCount,
    minutesSaved,
    hoursSaved,
    labourSavedUsd,
    minutesPerTicket: assumptions.minutesPerTicket,
    agentHourly: assumptions.agentHourly,
  };
}
