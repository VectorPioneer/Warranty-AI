/**
 * Single source of truth for brand / white-label strings, so the app can be
 * re-skinned for a client demo in seconds — in one place. Consumed by the header
 * (SiteHeader), the home footer, and the <metadata> in layout.tsx.
 *
 * Pure constants — client-safe (no server-only / SDK imports).
 *
 * NOTE: the model SYSTEM prompts in src/lib/anthropic.ts also name the company as
 * grounding/persona context; those are intentionally left as prompt content and are
 * NOT driven from here (changing a prompt can change model behaviour).
 */
export const BRAND = {
  /** Product wordmark (logo label). */
  name: "Warranty AI",
  /** Tagline under the wordmark and in the page <title>. */
  tagline: "Service & Warranty Operations",
  /** The manufacturer whose data this instance serves (header pill). */
  company: "Ironbark Outdoor Co.",
  /** <metadata> description for the app. */
  metaDescription:
    "Grounded retrieval-augmented triage for a manufacturer's service & warranty team. " +
    "One customer message in → retrieve, classify, route, rule on warranty, and draft a cited reply.",
  /**
   * Demo flag — the single switch that keeps the disclaimer truthful. When true,
   * `company` is a fictional/demonstration brand and the UI shows the disclaimer
   * below. Set false for a real-data deployment and the "fictional / illustrative"
   * wording disappears everywhere it is wired.
   */
  isDemo: true,
} as const;

/** Page <title>: e.g. "Warranty AI — Service & Warranty Operations". */
export const BRAND_TITLE = `${BRAND.name} — ${BRAND.tagline}`;

/**
 * The "fictional / illustrative" disclaimer, derived from `company` and gated on
 * `isDemo`, so it shows only for a demonstration brand (empty string otherwise).
 */
export const DEMO_DISCLAIMER = BRAND.isDemo
  ? `${BRAND.company} is a fictional brand; products, part numbers and warranty terms are illustrative.`
  : "";
