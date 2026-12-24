/**
 * The fictional sample shop. Name checked in PROGRESS.md; addresses are area-level only, contact details are
 * reserved fiction ranges (Ofcom 07700 900xxx, example.com).
 */
export const SHOP = {
  name: "Pebble & Plinth",
  domain: "pebble-and-plinth.example.com",
  myshopify: "sandbox-pebble-and-plinth.myshopify.com",
  area: "North Laine, Brighton",
  email: "hello@example.com",
  currency: "GBP",
  timeZone: "Europe/London",
  location: "Shop floor, North Laine",
  channel: "Saturday market stall (stock sheet)",
  lowStockDefault: 3,
  leadTimeDays: 14,
} as const

/** The shop's brand voice, used by both the template writer and the Claude prompt, and enforced by the checks. */
export const VOICE = {
  summary: "Warm, plain-spoken and specific, like the owner talking you through a piece on the shop floor.",
  rules: [
    "British English (colour, centre, grey).",
    "Lead with what it is and what it's for, then the material and how it's made.",
    "60 to 110 words of prose, then a short list of facts: size, material, care.",
    "No exclamation marks, no prices, no discount talk.",
    "Only claim what the product facts say. No 'eco-friendly', 'sustainable', 'natural' or 'handmade' unless the facts back it.",
  ],
  banned: ["elevate", "curated", "must-have", "luxurious", "luxury", "game-changer", "stunning", "perfect for everyone", "timeless", "unique", "exquisite", "indulge"],
  minWords: 60,
  maxWords: 110,
} as const

export function formatGBP(pence: number): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100)
}
