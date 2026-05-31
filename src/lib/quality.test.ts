import { describe, it, expect } from "vitest";
import { computeFaultSignals, type FaultTicket } from "./quality";

const NOW = 1_700_000_000_000; // fixed clock for determinism
const day = (d: number) => new Date(NOW - d * 86_400_000);

describe("computeFaultSignals", () => {
  it("flags a recent (product, component) cluster that exceeds its baseline", () => {
    const tickets: FaultTicket[] = [];
    // Recent cluster: 6 Drovers 4B / Ignition within the last 14 days.
    for (const d of [1, 2, 4, 6, 9, 12]) {
      tickets.push({ product: "Drovers 4B Gas BBQ", component: "Ignition", createdAt: day(d) });
    }
    // Recent variety so the cluster stands out.
    tickets.push({ product: "Station Kitchen 1800", component: "Burner/Cookbox", createdAt: day(3) });
    tickets.push({ product: "Coalfield Kamado", component: "Ceramic", createdAt: day(5) });
    tickets.push({ product: "Swagman Camp Stove", component: "Regulator/Gas", createdAt: day(7) });
    // Older varied history (>14 days) dilutes the baseline.
    const prods = ["Station Kitchen 1800", "Coalfield Kamado", "Swagman Camp Stove", "Skyline Patio Heater"];
    const comps = ["Burner/Cookbox", "Ceramic", "Regulator/Gas", "Electronics/Motor"];
    for (let i = 0; i < 18; i++) {
      tickets.push({ product: prods[i % 4]!, component: comps[i % 4]!, createdAt: day(20 + i) });
    }

    const ews = computeFaultSignals(tickets, { nowMs: NOW });
    const drovers = ews.find((w) => w.product.includes("Drovers") && w.component === "Ignition");
    expect(drovers).toBeTruthy();
    expect(drovers!.recentCount).toBe(6);
    expect(drovers!.recentShare).toBeGreaterThan(drovers!.baselineShare);
  });

  it("does not flag when faults are evenly spread (no concentration)", () => {
    const tickets: FaultTicket[] = [];
    for (let i = 0; i < 20; i++) {
      tickets.push({ product: `P${i % 5}`, component: `C${i % 5}`, createdAt: day(i) });
    }
    expect(computeFaultSignals(tickets, { nowMs: NOW })).toEqual([]);
  });

  it("ignores tickets without a component (e.g. parts rows)", () => {
    const tickets: FaultTicket[] = [1, 2, 3, 4].map((d) => ({
      product: "P",
      component: null,
      createdAt: day(d),
    }));
    expect(computeFaultSignals(tickets, { nowMs: NOW })).toEqual([]);
  });

  it("respects the minimum recent count (noise floor)", () => {
    const tickets: FaultTicket[] = [
      { product: "P", component: "C", createdAt: day(1) },
      { product: "P", component: "C", createdAt: day(2) },
      ...Array.from({ length: 10 }, (_, i) => ({
        product: `Q${i}`,
        component: `D${i}`,
        createdAt: day(20 + i),
      })),
    ];
    // Only 2 recent occurrences < default minRecentCount (3) → not flagged.
    expect(computeFaultSignals(tickets, { nowMs: NOW })).toEqual([]);
  });
});
