/**
 * Knowledge corpus — product-manual + warranty-policy chunks for Ironbark Outdoor Co.
 * (a fictional brand). Ported verbatim from the reference prototype
 * (reference/warranty-ai-demo.html). This is the ONLY ground truth the model is
 * allowed to use; it must never invent part numbers, durations, prices or policy.
 */

export type ChunkType = "troubleshooting" | "spec" | "parts" | "care" | "warranty";

export interface CorpusChunk {
  id: number;
  product: string;
  type: ChunkType;
  page: number;
  title: string;
  text: string;
}

/** Human-readable labels for chunk types (used in UI + prompt). */
export const TYPE_LABEL: Record<ChunkType, string> = {
  troubleshooting: "Troubleshooting",
  spec: "Specifications",
  parts: "Parts",
  care: "Care",
  warranty: "Warranty policy",
};

export const CORPUS: CorpusChunk[] = [
  {
    id: 1,
    product: "Drovers 4B Gas BBQ",
    type: "troubleshooting",
    page: 18,
    title: "Burners click but will not light",
    text: "If the igniter clicks on all burners but none light, the gas regulator has usually entered its safety bypass (excess-flow lockout) from a control knob being opened too quickly or the cylinder valve opened with a burner on. Reset it: turn all knobs and the cylinder valve OFF, disconnect the regulator from the cylinder, wait 30 seconds, reconnect, then open the cylinder valve slowly and fully before lighting one burner at a time. Also confirm the cylinder has gas, replace the AA battery in the ignition module, check the electrode-to-burner gap (3-5mm) and clear any blocked burner ports. The match-light hole on the right allows manual lighting.",
  },
  {
    id: 2,
    product: "Drovers 4B Gas BBQ",
    type: "troubleshooting",
    page: 19,
    title: "Low, yellow or uneven flame",
    text: "Persistent low or yellow flames across all burners point to the regulator sitting in bypass — perform the regulator reset (knobs off, disconnect 30s, reconnect, open cylinder slowly). Uneven heat on a single burner is usually a spider or insect nest blocking the venturi tube; remove the burner and clear the tube. Always use the correct LPG cylinder and the supplied regulator; incorrect gas type or a non-approved regulator causes poor performance and voids warranty.",
  },
  {
    id: 3,
    product: "Drovers 4B Gas BBQ",
    type: "spec",
    page: 6,
    title: "Specifications",
    text: "Drovers 4B: four 304-stainless tube burners, total rated input 52 MJ/h, LPG only, supplied R-29 regulator at 2.75 kPa. Cooking surface 304 stainless with porcelain cast-iron grates. Push-button piezo + AA battery ignition. Hood-mounted thermometer.",
  },
  {
    id: 4,
    product: "Drovers 4B Gas BBQ",
    type: "parts",
    page: 32,
    title: "Exploded diagram — replacement parts",
    text: "Drovers 4B parts (see exploded diagram, p.32): stainless burner tube BT-4S (x4), flame tamer / heat diffuser FT-200 (x4), porcelain cast-iron grate CG-46, ignition battery module IG-AA, ignition electrode EL-12, control knob KN-07, R-29 LPG regulator with hose.",
  },
  {
    id: 5,
    product: "Station Kitchen 1800",
    type: "spec",
    page: 7,
    title: "Specifications",
    text: "Station Kitchen 1800 built-in outdoor kitchen module: three main burners plus an enclosed wok side burner, 304-stainless cookbox, lockable cabinet storage. Supplied for LPG; natural-gas conversion via kit CK-NG. Total rated input 64 MJ/h.",
  },
  {
    id: 6,
    product: "Station Kitchen 1800",
    type: "troubleshooting",
    page: 21,
    title: "Rust on burner tubes or cookbox",
    text: "Light surface rust or tea-staining on stainless from coastal or humid air is cosmetic and wipes back with a stainless cleaner — it is not a structural fault. By contrast, rust that has perforated a burner tube or eaten through the cookbox wall, causing holes, flame distortion or gas escaping, is a material defect and should be raised as a warranty claim with photos. Cover the unit when not in use and clean after cooking to reduce surface marking.",
  },
  {
    id: 7,
    product: "Coalfield Kamado",
    type: "troubleshooting",
    page: 15,
    title: "Cannot reach or hold temperature",
    text: "The Coalfield ceramic kamado is controlled by the top and bottom vents — open both wide to climb in temperature, close them down to hold low-and-slow. If it overshoots or won't settle, make smaller vent changes and wait 10 minutes between them. A unit that runs away or will not get hot usually has a worn or misaligned felt gasket (CF-GSK) leaking air at the lid — inspect and replace the gasket. Use lump charcoal rather than briquettes for cleaner temperature control.",
  },
  {
    id: 8,
    product: "Coalfield Kamado",
    type: "parts",
    page: 28,
    title: "Exploded diagram — replacement parts",
    text: "Coalfield parts (exploded diagram, p.28): ceramic firebox CF-FB, heat deflector / pizza stone CF-DEF, lid felt gasket CF-GSK, stainless top vent CF-TV, hinge tension spring CF-HS, bamboo side shelves CF-SH.",
  },
  {
    id: 9,
    product: "Coalfield Kamado",
    type: "care",
    page: 24,
    title: "Ceramic care & cracking",
    text: "Fine hairline surface lines in the glaze (crazing) are normal in ceramic and do not affect performance. A structural crack that goes through the ceramic body is different and, if not caused by impact, thermal shock from a rapid temperature spike, or trapped moisture freezing, may be a manufacturing defect. Heat the kamado gradually, never pour cold water on hot ceramic, and store dry or covered.",
  },
  {
    id: 10,
    product: "Swagman Camp Stove",
    type: "troubleshooting",
    page: 9,
    title: "Flame too high, will not simmer",
    text: "If the Swagman flame is large and cannot be turned low enough to simmer, check how gas is supplied. Running directly off a screw-on canister gives limited fine control; for proper simmer control use the supplied hose-and-regulator to a refillable cylinder, which delivers a steady regulated pressure. Turn the control valve to its lowest detent slowly. Performance also drops in very cold or high-altitude conditions; warm the canister in your hands.",
  },
  {
    id: 11,
    product: "Swagman Camp Stove",
    type: "spec",
    page: 4,
    title: "Specifications",
    text: "Swagman portable two-burner camping stove: total rated input 14 MJ/h, piezo ignition, runs on a screw-on butane/propane canister or, via the supplied hose and regulator, a refillable LPG cylinder. Folding wind shields. Weight 4.1 kg.",
  },
  {
    id: 12,
    product: "Skyline Patio Heater",
    type: "troubleshooting",
    page: 11,
    title: "Flame lights then goes out",
    text: "If the Skyline lights but the flame dies after a few seconds, the thermocouple has not heated enough — hold the control knob in for 20-30 seconds after the pilot lights before releasing. A flame that cuts out later is often the oxygen-depletion sensor (ODS) or the tip-over switch doing its job: ensure the heater is upright on level ground and used outdoors with airflow. Shield the burner from strong wind.",
  },
  {
    id: 13,
    product: "Skyline Patio Heater",
    type: "care",
    page: 5,
    title: "Safety features",
    text: "The Skyline includes an oxygen-depletion sensor (ODS) that shuts gas off if oxygen drops, and a tip-over switch that cuts gas if the heater is knocked over. It is for outdoor, well-ventilated use only and must never be operated indoors or in an enclosed space. Both safety devices are normal operation, not faults.",
  },
  {
    id: 14,
    product: "All products",
    type: "warranty",
    page: 40,
    title: "Warranty — coverage periods",
    text: "Ironbark domestic warranty periods from date of purchase: stainless steel burners, cookbox and firebox — 5 years; cast-iron grates and flame tamers — 2 years; ignition systems, electrodes, batteries, electronic components and rotisserie motors — 1 year; hoses, regulators, control knobs, wheels, castors and thermometers (wear items) — 1 year; ceramic components on the Coalfield kamado — 3 years against manufacturing defect. Portable camping appliances (Swagman) carry a 1-year total warranty.",
  },
  {
    id: 15,
    product: "All products",
    type: "warranty",
    page: 41,
    title: "Warranty — exclusions",
    text: "Not covered: surface rust, tea-staining, discolouration, fading, paint and powder-coat finish, and seasoning effects, which are cosmetic. Also excluded is damage from misuse, accident, incorrect gas type, unapproved parts or modification, inadequate cleaning or maintenance, and any commercial or rental use (the warranty is for domestic use only). Consumables such as batteries and pizza stones are excluded.",
  },
  {
    id: 16,
    product: "All products",
    type: "warranty",
    page: 42,
    title: "Warranty — how to claim",
    text: "To make a claim, supply the model name, serial number, date and proof of purchase, and photos of the fault. Registering the product within 60 days of purchase speeds claims. Approved claims have the faulty covered part replaced free of charge; freight is handled per the current returns policy. Assessment is on the covered component, not the whole appliance.",
  },
  {
    id: 17,
    product: "All products",
    type: "warranty",
    page: 43,
    title: "Warranty — statutory consumer guarantees (separate from this warranty)",
    text: "This manufacturer's express warranty is in addition to, and does not limit, any rights a consumer has under applicable consumer-protection law. Statutory consumer guarantees can apply independently of the express warranty periods above: goods are generally expected to be of acceptable quality and to last a reasonable time given their price and nature, so a major component that fails sooner than a reasonable consumer would expect may still warrant a remedy even after the express warranty has lapsed or where an exclusion is claimed. These statutory rights are a matter for the customer's jurisdiction; assessment of them is a human/legal decision and is outside any automated determination.",
  },
];

export interface Sample {
  tag: string;
  /** Sender, as it would appear in an inbox: "Name <email>". Presentation only. */
  from: string;
  /** Email subject line. Presentation only. */
  subject: string;
  /** The customer message body — this is what is sent to /api/triage. */
  text: string;
}

export const SAMPLES: Sample[] = [
  {
    tag: "Ignition",
    from: "Marcus Bell <marcus.bell@gmail.com>",
    subject: "Drovers 4B igniter clicks but won't light",
    text: "We bought our Drovers 4B about 14 months ago. The igniter clicks on every burner but none of them will light anymore. I can still light it with a match through the hole and it runs fine after that. Is the ignition covered, and how do I fix it?",
  },
  {
    tag: "Rust",
    from: "Priya Nair <priya.nair@outlook.com>",
    subject: "Burner tubes rusted through — warranty claim?",
    text: "I've had the Station Kitchen 1800 for just over three years. The burner tubes have rusted through — there are actual holes and the flames are uneven now. Everything else looks okay. Can I get replacement burners under warranty?",
  },
  {
    tag: "Camping",
    from: "Tom Whitfield <twhitfield@bigpond.com>",
    subject: "Swagman flame won't turn down to simmer",
    text: "Just got the Swagman two-burner for a camping trip last month. The flame is huge and I can't turn it down low enough to simmer, it scorches everything. Is it faulty?",
  },
  {
    tag: "Parts",
    from: "Sophie Tran <sophie.tran@gmail.com>",
    subject: "Part numbers for Coalfield deflector & lid gasket",
    text: "Hi, could you tell me the part numbers for the heat deflector stone and the lid gasket on the Coalfield kamado? I'd like to order replacements.",
  },
  {
    tag: "Complaint",
    from: "Dave Robertson <dave.r@hotmail.com>",
    subject: "Third season of problems — I want a refund",
    text: "This is the THIRD season my BBQ has given me grief. Now the whole hood is rusting and the paint is peeling off after barely two years of light use. This is unacceptable for the price — I want a refund or a replacement unit.",
  },
  {
    tag: "Consumer law",
    from: "Helen Marsh <helen.marsh@gmail.com>",
    subject: "Cookbox corroded through at six years",
    text: "We've had the Station Kitchen 1800 for about six years and the stainless cookbox has corroded right through — there are actual holes in it now. I know the five-year warranty has run out, but surely a cookbox shouldn't rot through this quickly for a premium outdoor kitchen?",
  },
];
