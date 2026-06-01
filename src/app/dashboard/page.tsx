import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { getDashboardData, type CountBucket, type DayBucket } from "@/db/queries";
import { estimateImpact } from "@/lib/impact";

// Always read fresh from the tickets table; libsql needs the Node runtime.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function fmtUsd(n: number): string {
  if (n === 0) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(5)}`;
  return `$${n.toFixed(n < 1 ? 4 : 2)}`;
}
function fmtTokens(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}
function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}
function fmtHours(h: number): string {
  if (h === 0) return "0 hrs";
  return h < 10 ? `${h.toFixed(1)} hrs` : `${Math.round(h)} hrs`;
}

function BarList({ rows, max }: { rows: CountBucket[]; max: number }) {
  if (rows.length === 0) return <div className="note">No data yet.</div>;
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="barrow" key={r.label}>
          <span className="bl" title={r.label}>
            {r.label}
          </span>
          <span className="bartrack">
            <i style={{ width: `${max > 0 ? Math.max(4, (r.count / max) * 100) : 0}%` }} />
          </span>
          <span className="bn">{r.count}</span>
        </div>
      ))}
    </div>
  );
}

function OverTimeChart({ days }: { days: DayBucket[] }) {
  const W = 640;
  const H = 130;
  const pad = 6;
  const n = days.length;
  const maxCount = Math.max(1, ...days.map((d) => d.count));
  const slot = (W - pad * 2) / n;
  const barW = Math.max(3, Math.min(46, slot * 0.62));
  const labelEvery = Math.ceil(n / 8);

  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Tickets per day">
      <line className="axis" x1={pad} y1={H - 18} x2={W - pad} y2={H - 18} />
      {days.map((d, i) => {
        const x = pad + i * slot + (slot - barW) / 2;
        const h = (d.count / maxCount) * (H - 34);
        const y = H - 18 - h;
        return (
          <g key={d.date}>
            <title>{`${d.date}: ${d.count} ticket${d.count === 1 ? "" : "s"}, ${fmtUsd(d.costUsd)}`}</title>
            <rect className="bar" x={x} y={y} width={barW} height={Math.max(1, h)} />
            {i % labelEvery === 0 && (
              <text className="lbl" x={pad + i * slot + slot / 2} y={H - 5} textAnchor="middle">
                {d.date.slice(5)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default async function DashboardPage() {
  const data = await getDashboardData();

  if (data.totalTickets === 0) {
    return (
      <div className="wrap">
        <SiteHeader active="dashboard" />
        <div className="panel">
          <div className="empty-dash">
            <div className="big">No tickets yet</div>
            <div>
              Run enquiries on the{" "}
              <Link href="/" style={{ color: "var(--ember-2)" }}>
                Service Console
              </Link>
              , or run <span style={{ fontFamily: "var(--mono)" }}>npm run seed</span> to load sample
              history (and an Early Warning).
            </div>
          </div>
        </div>
      </div>
    );
  }

  const catMax = Math.max(0, ...data.byCategory.map((b) => b.count));
  const compMax = Math.max(0, ...data.byComponent.map((b) => b.count));
  const warrMax = Math.max(0, ...data.byWarrantyStatus.map((b) => b.count));
  const prodMax = Math.max(0, ...data.topProducts.map((b) => b.count));
  const avgCost = data.totalTickets > 0 ? data.totalCostUsd / data.totalTickets : 0;

  // Estimated impact for a non-technical buyer: auto-handled volume → labour saved,
  // shown against the actual AI spend so the ROI is obvious. Counts are real; the
  // minutes/rate are illustrative assumptions (src/lib/impact.ts).
  const impact = estimateImpact(data.deflectionEligibleCount);
  const roi =
    data.totalCostUsd > 0 ? `${Math.round(impact.labourSavedUsd / data.totalCostUsd)}×` : "—";

  return (
    <div className="wrap">
      <SiteHeader active="dashboard" />

      <p className="lede">
        Operations &amp; <b>product-quality intelligence</b> over the tickets ledger — deflection,
        routing, warranty outcomes, spend, and an early <b>recurring-fault signal</b>. Every row was
        produced by a grounded, server-side triage.
      </p>

      {/* KPIs */}
      <div className="dash-grid">
        <div className="stat">
          <div className="k">Total tickets</div>
          <div className="v">{data.totalTickets}</div>
          <div className="sub">
            {data.triageCount} triage · {data.partsCount} parts
          </div>
        </div>
        <div className="stat">
          <div className="k">Deflection-eligible</div>
          <div className="v">{Math.round(data.deflectionEligiblePct)}%</div>
          <div className="sub">high-confidence, non-escalated, informational</div>
        </div>
        <div className="stat">
          <div className="k">Total AI spend</div>
          <div className="v ember">{fmtUsd(data.totalCostUsd)}</div>
          <div className="sub">{fmtUsd(avgCost)} avg · {fmtTokens(data.totalInputTokens + data.totalOutputTokens)} tok</div>
        </div>
        <div className="stat">
          <div className="k">Early-warning flags</div>
          <div className="v ember">{data.earlyWarnings.length}</div>
          <div className="sub">
            {data.escalatedCount} escalated · {data.consumerLawFlagCount} consumer-law
          </div>
        </div>
      </div>

      {/* Estimated impact — value for a non-technical buyer, beside the actual AI spend */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="phead">
          <span className="ix">$</span>
          <h2>Estimated impact · illustrative</h2>
        </div>
        <div className="pbody">
          <div className="dash-grid" style={{ marginBottom: 12 }}>
            <div className="stat">
              <div className="k">Tickets auto-handled</div>
              <div className="v ember">{impact.autoHandled}</div>
              <div className="sub">high-confidence, non-escalated, informational</div>
            </div>
            <div className="stat">
              <div className="k">Agent time saved</div>
              <div className="v">{fmtHours(impact.hoursSaved)}</div>
              <div className="sub">@ {impact.minutesPerTicket} min / ticket</div>
            </div>
            <div className="stat">
              <div className="k">Est. labour saved</div>
              <div className="v ember">{fmtUsd(impact.labourSavedUsd)}</div>
              <div className="sub">@ ${impact.agentHourly} / agent-hour</div>
            </div>
            <div className="stat">
              <div className="k">AI spend (actual)</div>
              <div className="v">{fmtUsd(data.totalCostUsd)}</div>
              <div className="sub">≈ {roi} labour saved per $1 spent</div>
            </div>
          </div>
          <div className="note">
            Ticket counts are real (from the tickets ledger). The{" "}
            <b>{impact.minutesPerTicket} min/ticket</b> and <b>${impact.agentHourly}/agent-hour</b>{" "}
            figures are <b>illustrative</b> planning assumptions — tune them in{" "}
            <span style={{ fontFamily: "var(--mono)" }}>src/lib/impact.ts</span>.
          </div>
        </div>
      </div>

      {/* Early warning — prominent */}
      <div className="panel ew-panel" style={{ marginBottom: 18 }}>
        <div className="phead">
          <span className="ix">⚑</span>
          <h2>Early warning · recurring faults (last 14 days)</h2>
        </div>
        <div className="pbody">
          {data.earlyWarnings.length > 0 ? (
            <div className="ews">
              {data.earlyWarnings.map((w) => (
                <div className="ew" key={`${w.product}-${w.component}`}>
                  <div className="ew-main">
                    <span className="ew-prod">{w.product}</span>
                    <span className="ew-comp">{w.component}</span>
                  </div>
                  <div className="ew-count">
                    {w.recentCount}×<small>recent</small>
                  </div>
                  <div className="ew-stat">
                    <b>{pct(w.recentShare)}</b> of recent tickets vs {pct(w.baselineShare)} baseline ·{" "}
                    {Number.isFinite(w.lift) ? `${w.lift.toFixed(1)}× over expected` : "newly emerging"}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="ew-ok">
              <span className="dot" style={{ background: "var(--sage)" }} />
              No recurring-fault clusters above threshold in the recent window.
            </div>
          )}
        </div>
      </div>

      {/* Category + component */}
      <div className="dash-cols">
        <div className="panel">
          <div className="phead">
            <span className="ix">▣</span>
            <h2>Tickets by category</h2>
          </div>
          <div className="pbody">
            <BarList rows={data.byCategory} max={catMax} />
          </div>
        </div>
        <div className="panel">
          <div className="phead">
            <span className="ix">⬡</span>
            <h2>Faults by component</h2>
          </div>
          <div className="pbody">
            <BarList rows={data.byComponent} max={compMax} />
          </div>
        </div>
      </div>

      {/* Warranty + over time */}
      <div className="dash-cols">
        <div className="panel">
          <div className="phead">
            <span className="ix">⚖</span>
            <h2>Warranty outcomes</h2>
          </div>
          <div className="pbody">
            <BarList rows={data.byWarrantyStatus} max={warrMax} />
          </div>
        </div>
        <div className="panel">
          <div className="phead">
            <span className="ix">◷</span>
            <h2>Tickets over time</h2>
          </div>
          <div className="pbody">
            <OverTimeChart days={data.overTime} />
          </div>
        </div>
      </div>

      {/* Top products */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="phead">
          <span className="ix">★</span>
          <h2>Top products by issue volume</h2>
        </div>
        <div className="pbody">
          <BarList
            rows={data.topProducts.map((p) => ({ label: p.product, count: p.count }))}
            max={prodMax}
          />
        </div>
      </div>

      {/* Recent tickets */}
      <div className="panel">
        <div className="phead">
          <span className="ix">≣</span>
          <h2>Recent tickets</h2>
        </div>
        <div className="pbody" style={{ overflowX: "auto" }}>
          <table className="ttable">
            <thead>
              <tr>
                <th>When</th>
                <th>Product</th>
                <th>Category</th>
                <th>Component</th>
                <th>Priority</th>
                <th>Warranty</th>
                <th>Cost</th>
              </tr>
            </thead>
            <tbody>
              {data.recentTickets.map((t) => (
                <tr key={t.id}>
                  <td className="mono">{t.createdAt.toLocaleDateString()}</td>
                  <td>{t.product}</td>
                  <td>
                    <span className="chiptag">{t.category}</span>
                  </td>
                  <td className="mono">{t.component ?? "—"}</td>
                  <td>
                    {t.priority}
                    {t.escalated ? " ⤴" : ""}
                  </td>
                  <td>
                    {t.warrantyStatus}
                    {t.consumerLawFlag ? " ⚑" : ""}
                  </td>
                  <td className="mono">{fmtUsd(t.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <footer className="site">
        <div>
          <b>Operations &amp; quality dashboard.</b> Real queries over the local tickets table.{" "}
          Warranty output is decision support for a human — this system issues no legal
          determinations.
        </div>
      </footer>
    </div>
  );
}
