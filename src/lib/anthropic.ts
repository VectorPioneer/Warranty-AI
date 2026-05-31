import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { TYPE_LABEL } from "@/lib/corpus";
import type { RetrievedChunk } from "@/lib/retrieval";
import { extractSkus } from "@/lib/sources";
import { computeCostUsd } from "@/lib/pricing";
import {
  CATEGORIES,
  COMPONENTS,
  PRIORITIES,
  QUEUES,
  WARRANTY_STATUSES,
  type FindPartsResult,
  type TriageResult,
  type Usage,
} from "@/lib/triage-types";

/**
 * Server-only Anthropic layer. The API key is read here and NEVER leaves the
 * server — this module imports "server-only" so any accidental client import is
 * a build error. The triage result is produced via forced tool-use (no string
 * parsing): the model MUST call `submit_triage`, and we read the structured
 * result straight from the tool_use block's validated input.
 */

export const DEFAULT_MODEL = "claude-sonnet-4-6";

const TOOL_NAME = "submit_triage";

/** The forced tool. Its input_schema is the triage contract the model must fill. */
const SUBMIT_TRIAGE_TOOL: Anthropic.Tool = {
  name: TOOL_NAME,
  description:
    "Record the triage decision for the customer enquiry: classification, routing, " +
    "warranty determination, and a cited draft reply. Call this exactly once.",
  input_schema: {
    type: "object",
    properties: {
      category: {
        type: "string",
        enum: [...CATEGORIES],
        description: "The single best category for the enquiry.",
      },
      component: {
        type: "string",
        enum: [...COMPONENTS],
        description:
          "The faulty / subject component, used for product-quality trend detection. " +
          "Ignition = igniter/spark/electrode/battery; Burner/Cookbox = burner tubes, cookbox, " +
          "firebox, rust-through; Regulator/Gas = regulator, hose, gas supply, simmer/pressure; " +
          "Ceramic = kamado body, cracks, crazing; Finish/Cosmetic = paint, surface rust, " +
          "discolouration; Grates/Tamers = grates, flame tamers; Electronics/Motor = rotisserie/" +
          "electronic parts; Other = anything else or general.",
      },
      priority: {
        type: "string",
        enum: [...PRIORITIES],
        description:
          "Urgency. Safety risks (gas escaping, indoor use) are Urgent; clear warranty " +
          "defects or angry refund demands are High; routine questions are Normal/Low.",
      },
      queue: {
        type: "string",
        enum: [...QUEUES],
        description:
          "Where to route the ticket. Use 'Escalations / Manager' for refund/replacement " +
          "demands or threats; 'Spare Parts' for part-number requests; 'Warranty Team' for " +
          "coverage decisions; 'Technical Support' for fix-it troubleshooting.",
      },
      summary: {
        type: "string",
        description: "One sentence summarizing the enquiry. 22 words maximum.",
      },
      confidence: {
        type: "number",
        description:
          "Your confidence in this overall assessment, from 0 to 1. Be honest: lower it when the " +
          "message is ambiguous, the sources don't clearly cover the issue, or the warranty call is " +
          "borderline. Values below 0.6 will route the ticket to a human manager.",
      },
      warranty: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: [...WARRANTY_STATUSES],
            description:
              "The STATED (express) warranty position, grounded in the warranty sources. 'Needs " +
              "review' if the customer gives no purchase date; 'Not applicable' if it is not a " +
              "warranty matter.",
          },
          reason: {
            type: "string",
            description:
              "1–2 sentences justifying the status, citing the relevant source(s) as [n].",
          },
          consumerLawConsideration: {
            type: "object",
            properties: {
              flag: {
                type: "boolean",
                description:
                  "Set TRUE when the STATED warranty has lapsed or excludes the issue BUT a " +
                  "statutory consumer-guarantee consideration may still apply — e.g. a MAJOR " +
                  "component (cookbox, firebox, burners, ceramic body) failing sooner than a " +
                  "consumer could reasonably expect for the price. Otherwise false. This is NOT a " +
                  "cosmetic-only or wear-item situation.",
              },
              note: {
                type: "string",
                description:
                  "If flag is true: one sentence noting a statutory consumer-guarantee consideration " +
                  "may apply and that THIS IS A FLAG FOR HUMAN/LEGAL REVIEW, NOT A LEGAL CONCLUSION, " +
                  "citing the statutory-rights source [n]. If flag is false: empty string.",
              },
            },
            required: ["flag", "note"],
            additionalProperties: false,
          },
        },
        required: ["status", "reason", "consumerLawConsideration"],
        additionalProperties: false,
      },
      reply: {
        type: "string",
        description:
          "Warm, professional draft reply for an agent to send with light edits. 60–130 words. " +
          "Opens exactly with 'Hi there,'. Contains [n] citation markers referencing the sources. " +
          "If the warranty status is 'Needs review', politely ask the customer for proof of purchase.",
      },
      citations: {
        type: "array",
        items: { type: "number" },
        description: "The source numbers actually cited in the reply and/or warranty reason.",
      },
    },
    required: [
      "category",
      "component",
      "priority",
      "queue",
      "summary",
      "confidence",
      "warranty",
      "reply",
      "citations",
    ],
    additionalProperties: false,
  },
};

const SYSTEM_PROMPT = `You are "Warranty AI", the service & warranty operations assistant for Ironbark Outdoor Co. (barbecues, outdoor kitchens, camping gear, patio heaters).

You are given ONE customer message and a set of numbered KNOWLEDGE SOURCES retrieved from the product manuals and warranty policy. Using ONLY these sources plus the customer message: classify the enquiry, route it, decide the warranty position, and draft a reply an agent could send with light edits. Record everything by calling the submit_triage tool exactly once.

Rules:
- Ground everything in the sources. NEVER invent part numbers, warranty durations, prices or policies that are not in the sources. If the sources do not answer something, say so plainly and route for human review.
- Warranty logic: compare the faulty component against the coverage periods and exclusions in the sources, using the length of time the customer says they have owned the product. If they give no purchase date, set status "Needs review" and ask for proof of purchase. Cosmetic issues (surface rust, tea-staining, paint, discolouration, fading) are excluded; perforation or structural failure of a covered component is a defect.
- Statutory consumer guarantees are SEPARATE from this express warranty. When the express warranty has lapsed OR an exclusion is claimed BUT a major component has failed sooner than a consumer could reasonably expect, set warranty.consumerLawConsideration.flag = true and write a note that flags it for human/legal review (never a legal conclusion), citing the statutory-rights source. This system never issues legal determinations — it is decision support for a human.
- Classify the faulty 'component' for product-quality trend detection, and set 'confidence' honestly (lower it when ambiguous, sources are thin, or the call is borderline).
- Cite sources inline using [n] matching the source numbers, in BOTH the reply and the warranty reason. Only cite sources you were given. List every number you cite in "citations".
- The reply is a draft for an agent (agent-in-the-loop): warm, professional, 60–130 words, opening exactly with "Hi there,". Do not state legal conclusions in the reply; if a statutory consideration is flagged, keep the reply supportive and let a human handle that angle.`;

/** Build the numbered KNOWLEDGE SOURCES block from retrieved chunks. */
function sourcesBlock(sources: RetrievedChunk[]): string {
  return sources
    .map((s, i) => {
      const c = s.chunk;
      return `[${i + 1}] (${c.product} — ${TYPE_LABEL[c.type]} — ${c.title}, p.${c.page})\n${c.text}`;
    })
    .join("\n\n");
}

/** Zod guard for the tool input — defends against malformed tool output. */
const triageResultSchema = z.object({
  category: z.enum(CATEGORIES),
  component: z.enum(COMPONENTS),
  priority: z.enum(PRIORITIES),
  queue: z.enum(QUEUES),
  summary: z.string().min(1),
  confidence: z.number().min(0).max(1),
  warranty: z.object({
    status: z.enum(WARRANTY_STATUSES),
    reason: z.string().min(1),
    consumerLawConsideration: z.object({
      flag: z.boolean(),
      note: z.string(),
    }),
  }),
  reply: z.string().min(1),
  citations: z.array(z.number()),
});

let client: Anthropic | null = null;

function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new TriageError(
      "ANTHROPIC_API_KEY is not set. Add it to .env.local (server-side only).",
      "missing_key",
    );
  }
  if (!client) client = new Anthropic({ apiKey });
  return client;
}

export type TriageErrorKind = "missing_key" | "no_tool_use" | "invalid_output" | "api_error";

export class TriageError extends Error {
  constructor(
    message: string,
    public readonly kind: TriageErrorKind,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "TriageError";
  }
}

export interface RunTriageResult {
  result: TriageResult;
  usage: Usage;
}

/**
 * Run the grounded triage for one message against the retrieved sources.
 * Returns the validated structured result plus token usage + computed cost.
 */
export async function runTriage(
  message: string,
  sources: RetrievedChunk[],
): Promise<RunTriageResult> {
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  const anthropic = getClient();

  const userContent = `CUSTOMER MESSAGE:\n${message}\n\nKNOWLEDGE SOURCES:\n${sourcesBlock(sources)}`;

  let response: Anthropic.Message;
  try {
    response = await anthropic.messages.create({
      model,
      max_tokens: 1536,
      system: SYSTEM_PROMPT,
      tools: [SUBMIT_TRIAGE_TOOL],
      tool_choice: { type: "tool", name: TOOL_NAME },
      messages: [{ role: "user", content: userContent }],
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      throw new TriageError(
        `Anthropic API error (${err.status ?? "network"}): ${err.message}`,
        "api_error",
        err.status,
      );
    }
    throw new TriageError(
      `Failed to reach the model: ${err instanceof Error ? err.message : String(err)}`,
      "api_error",
    );
  }

  const toolUse = response.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === TOOL_NAME,
  );
  if (!toolUse) {
    throw new TriageError("Model did not return a submit_triage tool call.", "no_tool_use");
  }

  const parsed = triageResultSchema.safeParse(toolUse.input);
  if (!parsed.success) {
    throw new TriageError(
      `submit_triage output failed validation: ${parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
      "invalid_output",
    );
  }

  // Grounding integrity: keep citations honest and the prose free of dead chips.
  const inRange = (n: number) => Number.isInteger(n) && n >= 1 && n <= sources.length;
  // Strip any out-of-range [n] markers from the prose so no citation chip points nowhere.
  const stripInvalid = (t: string) =>
    t.replace(/\[(\d+)\]/g, (full, d) => (inRange(Number(d)) ? full : ""));
  const reply = stripInvalid(parsed.data.reply);
  const reason = stripInvalid(parsed.data.warranty.reason);
  const clNote = stripInvalid(parsed.data.warranty.consumerLawConsideration.note);
  // Reconcile citations[] with the [n] markers actually present in the prose.
  const markersInProse = new Set<number>();
  for (const text of [reply, reason, clNote]) {
    for (const m of text.matchAll(/\[(\d+)\]/g)) {
      const n = Number(m[1]);
      if (inRange(n)) markersInProse.add(n);
    }
  }
  const declared = parsed.data.citations.map((n) => Math.round(n)).filter(inRange);
  const citations = [...new Set([...declared, ...markersInProse])].sort((a, b) => a - b);

  const result: TriageResult = {
    category: parsed.data.category,
    component: parsed.data.component,
    priority: parsed.data.priority,
    queue: parsed.data.queue,
    summary: parsed.data.summary,
    confidence: parsed.data.confidence,
    warranty: {
      status: parsed.data.warranty.status,
      reason,
      consumerLawConsideration: {
        flag: parsed.data.warranty.consumerLawConsideration.flag,
        note: stripInvalid(parsed.data.warranty.consumerLawConsideration.note),
      },
    },
    reply,
    citations,
  };

  const usage = buildUsage(model, response.usage);
  return { result, usage };
}

function buildUsage(model: string, u: Anthropic.Usage): Usage {
  return {
    model,
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    costUsd: computeCostUsd(model, u.input_tokens, u.output_tokens),
  };
}

// ── Capability 2: Parts finder (find_parts tool) ────────────────────────────

const FIND_PARTS_TOOL_NAME = "find_parts";

const FIND_PARTS_TOOL: Anthropic.Tool = {
  name: FIND_PARTS_TOOL_NAME,
  description:
    "Identify the replacement part(s) the customer is asking for, using ONLY the part numbers " +
    "present in the provided sources. Call this exactly once.",
  input_schema: {
    type: "object",
    properties: {
      candidates: {
        type: "array",
        description:
          "Matching parts, most confident first. ONLY include a partNumber that literally appears " +
          "in the sources — never guess or fabricate a SKU. Empty array if nothing matches.",
        items: {
          type: "object",
          properties: {
            partNumber: { type: "string", description: "The exact SKU from the sources, e.g. CF-GSK." },
            name: { type: "string", description: "The part's name as described in the sources." },
            product: { type: "string", description: "The product this part belongs to." },
            page: { type: "number", description: "The source page the part appears on." },
            confidence: {
              type: "number",
              description: "0–1 confidence this is the part the customer means.",
            },
            note: { type: "string", description: "Short clarification or caveat (may be empty)." },
          },
          required: ["partNumber", "name", "product", "page", "confidence", "note"],
          additionalProperties: false,
        },
      },
      needPhoto: {
        type: "boolean",
        description:
          "True when you cannot confidently identify the part from the description and sources — " +
          "the agent should ask the customer for a photo of the part or the exploded diagram.",
      },
    },
    required: ["candidates", "needPhoto"],
    additionalProperties: false,
  },
};

const PARTS_SYSTEM_PROMPT = `You are "Warranty AI" parts assistant for Ironbark Outdoor Co.

You are given a customer's part description (and maybe a product) plus numbered KNOWLEDGE SOURCES from the parts catalogue / exploded diagrams. Identify the replacement part(s) by calling find_parts exactly once.

Rules:
- Use ONLY part numbers that literally appear in the sources. NEVER invent or guess a SKU.
- Rank candidates by confidence (0–1). Include the product and source page for each.
- If the description is too vague to match confidently, or the part is not in the sources, set needPhoto = true and return only the candidates you are genuinely confident about (which may be none). The agent will then ask the customer for a photo of the part or the exploded diagram.`;

const findPartsSchema = z.object({
  candidates: z.array(
    z.object({
      partNumber: z.string().min(1),
      name: z.string(),
      product: z.string(),
      page: z.number(),
      confidence: z.number().min(0).max(1),
      note: z.string(),
    }),
  ),
  needPhoto: z.boolean(),
});

export interface RunFindPartsResult {
  result: FindPartsResult;
  usage: Usage;
}

/** Run the grounded parts lookup against retrieved parts sources. */
export async function runFindParts(
  description: string,
  product: string | undefined,
  sources: RetrievedChunk[],
): Promise<RunFindPartsResult> {
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  const anthropic = getClient();

  const productLine = product ? `PRODUCT: ${product}\n` : "";
  const userContent = `${productLine}PART DESCRIPTION:\n${description}\n\nKNOWLEDGE SOURCES:\n${sourcesBlock(sources)}`;

  let response: Anthropic.Message;
  try {
    response = await anthropic.messages.create({
      model,
      max_tokens: 1024,
      system: PARTS_SYSTEM_PROMPT,
      tools: [FIND_PARTS_TOOL],
      tool_choice: { type: "tool", name: FIND_PARTS_TOOL_NAME },
      messages: [{ role: "user", content: userContent }],
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      throw new TriageError(
        `Anthropic API error (${err.status ?? "network"}): ${err.message}`,
        "api_error",
        err.status,
      );
    }
    throw new TriageError(
      `Failed to reach the model: ${err instanceof Error ? err.message : String(err)}`,
      "api_error",
    );
  }

  const toolUse = response.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === FIND_PARTS_TOOL_NAME,
  );
  if (!toolUse) {
    throw new TriageError("Model did not return a find_parts tool call.", "no_tool_use");
  }

  const parsed = findPartsSchema.safeParse(toolUse.input);
  if (!parsed.success) {
    throw new TriageError(
      `find_parts output failed validation: ${parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
      "invalid_output",
    );
  }

  // Grounding guard: keep only candidates whose SKU is a WHOLE part number present
  // in the sources (exact membership, not a substring — blocks partial/garbage SKUs).
  const sourceSkus = extractSkus(sources.map((s) => s.chunk.text).join("\n"));
  const grounded = parsed.data.candidates.filter((c) => sourceSkus.has(c.partNumber.toUpperCase()));
  const result: FindPartsResult = {
    candidates: grounded.sort((a, b) => b.confidence - a.confidence),
    needPhoto: parsed.data.needPhoto || grounded.length === 0,
  };

  return { result, usage: buildUsage(model, response.usage) };
}
