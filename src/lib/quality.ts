/**
 * Quality intelligence (the DETECT capability) — recurring-fault detection.
 *
 * Group recent tickets by (product, component) over a rolling window, compare each
 * group's recent share to its baseline share across all history, and flag groups
 * that exceed the baseline by a ratio as Early Warnings. Simple, but real: this is
 * what turns a pile of support tickets into a product-quality signal.
 *
 * Pure + deterministic (takes `nowMs`) so it is unit-testable.
 */

export interface FaultTicket {
  product: string;
  component: string | null;
  createdAt: Date;
}

export interface EarlyWarning {
  product: string;
  component: string;
  recentCount: number;
  recentShare: number;
  baselineShare: number;
  /** recentShare / baselineShare — how much the cluster is over-represented now. */
  lift: number;
}

export interface FaultSignalOptions {
  /** Cap on how many of the most recent tickets form the window. */
  windowCount?: number;
  /** Only tickets within this many days count as "recent". */
  windowDays?: number;
  /** Minimum recent occurrences before a group can be flagged (noise floor). */
  minRecentCount?: number;
  /** Flag when recentShare exceeds baselineShare by at least this ratio. */
  ratio?: number;
  /** Current time (injected for determinism). */
  nowMs?: number;
}

const DAY_MS = 86_400_000;

interface Group {
  product: string;
  component: string;
  count: number;
}

/** Group-key for a (product, component) pair. Values never contain a newline. */
function keyOf(product: string, component: string): string {
  return `${product}\n${component}`;
}

function tally(tickets: { product: string; component: string }[]): Map<string, Group> {
  const map = new Map<string, Group>();
  for (const t of tickets) {
    const key = keyOf(t.product, t.component);
    const g = map.get(key) ?? { product: t.product, component: t.component, count: 0 };
    g.count += 1;
    map.set(key, g);
  }
  return map;
}

/** Compute the Early Warning clusters from a set of triage tickets. */
export function computeFaultSignals(
  tickets: FaultTicket[],
  opts: FaultSignalOptions = {},
): EarlyWarning[] {
  const {
    windowCount = 30,
    windowDays = 14,
    minRecentCount = 3,
    ratio = 1.5,
    nowMs = Date.now(),
  } = opts;

  // Only tickets with a component participate (triage rows, not parts lookups).
  const withComponent = tickets.filter(
    (t): t is FaultTicket & { component: string } => Boolean(t.component),
  );
  const allTotal = withComponent.length;
  if (allTotal === 0) return [];

  const allGroup = tally(withComponent);

  // Recent window: within `windowDays`, capped at the `windowCount` most recent.
  const cutoff = nowMs - windowDays * DAY_MS;
  const recent = withComponent
    .filter((t) => t.createdAt.getTime() >= cutoff)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, windowCount);
  const recentTotal = recent.length;
  if (recentTotal === 0) return [];

  const recentGroup = tally(recent);

  const warnings: EarlyWarning[] = [];
  for (const [key, g] of recentGroup) {
    if (g.count < minRecentCount) continue;
    const recentShare = g.count / recentTotal;
    const baselineShare = (allGroup.get(key)?.count ?? 0) / allTotal;
    const lift = baselineShare > 0 ? recentShare / baselineShare : Infinity;
    if (recentShare > baselineShare * ratio) {
      warnings.push({
        product: g.product,
        component: g.component,
        recentCount: g.count,
        recentShare,
        baselineShare,
        lift,
      });
    }
  }

  return warnings.sort((a, b) => b.recentCount - a.recentCount || b.lift - a.lift);
}
