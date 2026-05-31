import { NextResponse } from "next/server";
import { z } from "zod";

import { retrieveForParts } from "@/lib/retrieval/triage-retrieval";
import { runFindParts, TriageError } from "@/lib/anthropic";
import { insertTicket } from "@/db/queries";
import { primaryProduct, toTriageSources } from "@/lib/sources";
import type { PartsResponse } from "@/lib/triage-types";

export const runtime = "nodejs";

const requestSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, "A part description is required.")
    .max(6000, "Description is too long (max 6000 characters)."),
  product: z.string().trim().max(120).optional(),
});

const TOP_K = 4;

export async function POST(req: Request): Promise<NextResponse> {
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
  const { description, product } = parsed.data;

  // Retrieve parts sources (guarantees the parts catalogue for the referenced product).
  const retrieved = await retrieveForParts(description, product, TOP_K);
  if (retrieved.length === 0) {
    return NextResponse.json(
      {
        candidates: [],
        needPhoto: true,
        sources: [],
        usage: { model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6", inputTokens: 0, outputTokens: 0, costUsd: 0 },
      } satisfies PartsResponse,
      { status: 200 },
    );
  }
  const sources = toTriageSources(retrieved);

  let parts;
  try {
    parts = await runFindParts(description, product, retrieved);
  } catch (err) {
    if (err instanceof TriageError) {
      const status =
        err.kind === "missing_key" ? 500 : err.kind === "api_error" ? (err.status ?? 502) : 502;
      return NextResponse.json({ error: err.message, kind: err.kind }, { status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error during parts lookup." },
      { status: 500 },
    );
  }

  const { result, usage } = parts;

  // Persist the parts result to the ledger (resilient).
  try {
    const matchedProduct = result.candidates[0]?.product ?? product ?? primaryProduct(sources);
    await insertTicket({
      kind: "parts",
      message: description,
      product: matchedProduct,
      category: "Parts request",
      component: null,
      priority: "Normal",
      queue: "Spare Parts",
      summary: result.candidates.length
        ? `Parts lookup: ${result.candidates.map((c) => c.partNumber).join(", ")}`
        : "Parts lookup: needs a photo to identify",
      confidence: null,
      warrantyStatus: "Not applicable",
      warrantyReason: "",
      reply: "",
      citations: [],
      sources,
      partsResult: result,
      model: usage.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costUsd: usage.costUsd,
    });
  } catch (err) {
    console.error("[parts] failed to persist ticket:", err);
  }

  const response: PartsResponse = {
    candidates: result.candidates,
    needPhoto: result.needPhoto,
    sources,
    usage,
  };
  return NextResponse.json(response);
}
