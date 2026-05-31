import { describe, it, expect } from "vitest";
import { applyRoutingOverride } from "./triage-policy";
import type { TriageResult } from "./triage-types";

function base(overrides: Partial<TriageResult> = {}): TriageResult {
  return {
    category: "Troubleshooting",
    component: "Ignition",
    priority: "Normal",
    queue: "Technical Support",
    summary: "x",
    confidence: 0.9,
    warranty: {
      status: "Not applicable",
      reason: "x",
      consumerLawConsideration: { flag: false, note: "" },
    },
    reply: "Hi there,",
    citations: [],
    ...overrides,
  };
}

describe("applyRoutingOverride", () => {
  it("does not escalate a confident, non-complaint, unflagged ticket", () => {
    const r = applyRoutingOverride(base());
    expect(r.escalation.escalated).toBe(false);
    expect(r.queue).toBe("Technical Support");
    expect(r.priority).toBe("Normal");
    expect(r.escalation.reasons).toEqual([]);
  });

  it("escalates on low confidence and bumps priority to High", () => {
    const r = applyRoutingOverride(base({ confidence: 0.4 }));
    expect(r.escalation.escalated).toBe(true);
    expect(r.queue).toBe("Escalations / Manager");
    expect(r.priority).toBe("High");
    expect(r.escalation.reasons.some((x) => /confidence/i.test(x))).toBe(true);
  });

  it("escalates a complaint", () => {
    const r = applyRoutingOverride(base({ category: "Complaint" }));
    expect(r.escalation.escalated).toBe(true);
    expect(r.escalation.reasons.some((x) => /complaint/i.test(x))).toBe(true);
  });

  it("escalates when the consumer-law flag is set", () => {
    const r = applyRoutingOverride(
      base({
        warranty: {
          status: "Likely not covered",
          reason: "x",
          consumerLawConsideration: { flag: true, note: "y" },
        },
      }),
    );
    expect(r.escalation.escalated).toBe(true);
    expect(r.escalation.reasons.some((x) => /consumer/i.test(x))).toBe(true);
  });

  it("does not downgrade an Urgent priority when escalating", () => {
    const r = applyRoutingOverride(base({ category: "Complaint", priority: "Urgent" }));
    expect(r.priority).toBe("Urgent");
    expect(r.queue).toBe("Escalations / Manager");
  });
});
