import { NextResponse } from "next/server";
import { z } from "zod";

import { retrieveForTriage } from "@/lib/retrieval/triage-retrieval";
import { runTriage, TriageError } from "@/lib/anthropic";
import { applyRoutingOverride } from "@/lib/triage-policy";
import { insertTicket } from "@/db/queries";
import { primaryProduct, toTriageSources } from "@/lib/sources";
import type { TriageResponse } from "@/lib/triage-types";

export const runtime = "nodejs";

const requestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Message is required.")
    .max(6000, "Message is too long (max 6000 characters)."),
});

const TOP_K = 4;

export async function POST(req: Request): Promise<NextResponse> {
  // 1. Validate input.
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join(" ") },
      { status: 400 },
    );
  }
  const { message } = parsed.data;

  // 2. Retrieve grounding sources (behind the Retriever interface). For possible
  //    warranty/defect matters this also guarantees the governing warranty policy
  //    is included, so a coverage determination is always grounded in a real source.
  const retrieved = await retrieveForTriage(message, TOP_K);
  if (retrieved.length === 0) {
    return NextResponse.json(
      {
        error:
          "No knowledge sources matched this message, so it can't be grounded. Route to a human for review.",
      },
      { status: 422 },
    );
  }
  const sources = toTriageSources(retrieved);

  // 3. Grounded triage via forced tool-use.
  let triage;
  try {
    triage = await runTriage(message, retrieved);
  } catch (err) {
    if (err instanceof TriageError) {
      const status =
        err.kind === "missing_key" ? 500 : err.kind === "api_error" ? (err.status ?? 502) : 502;
      return NextResponse.json({ error: err.message, kind: err.kind }, { status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error during triage." },
      { status: 500 },
    );
  }

  const { result, usage } = triage;

  // 4. Deterministic routing override (safety net): escalate on low confidence,
  //    complaints, or a statutory consumer-guarantee flag — regardless of the model.
  const routed = applyRoutingOverride(result);
  const product = primaryProduct(sources);

  // 5. Persist the ticket (operations + spend + quality ledger). Resilient: a
  //    persistence hiccup is logged, not fatal — the agent still needs the draft.
  try {
    await insertTicket({
      kind: "triage",
      message,
      product,
      category: result.category,
      component: result.component,
      priority: routed.priority,
      queue: routed.queue,
      summary: result.summary,
      confidence: result.confidence,
      warrantyStatus: result.warranty.status,
      warrantyReason: result.warranty.reason,
      consumerLawFlag: result.warranty.consumerLawConsideration.flag,
      consumerLawNote: result.warranty.consumerLawConsideration.note,
      escalated: routed.escalation.escalated,
      escalationReasons: routed.escalation.reasons,
      reply: result.reply,
      citations: result.citations,
      sources,
      model: usage.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costUsd: usage.costUsd,
    });
  } catch (err) {
    console.error("[triage] failed to persist ticket:", err);
  }

  // 6. Respond with the full contract (priority/queue reflect the override).
  const response: TriageResponse = {
    category: result.category,
    component: result.component,
    priority: routed.priority,
    queue: routed.queue,
    summary: result.summary,
    confidence: result.confidence,
    warranty: result.warranty,
    reply: result.reply,
    citations: result.citations,
    escalation: routed.escalation,
    sources,
    usage,
  };

  return NextResponse.json(response);
}
