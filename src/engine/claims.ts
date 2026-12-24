import { VOICE } from "@/content/shop"
import type { ClaimFlag, Facts, Product, Proposal } from "./types"

/**
 * Checks on a product description before a person publishes it. Environmental and origin claims must be backed by the
 * product's facts (the CMA's Green Claims Code asks for claims to be truthful and substantiated). Nothing is blocked:
 * each flag tells the reviewer what to look at.
 */
interface ClaimRule {
  label: string
  re: RegExp
  /** True when the facts back the claim. */
  backed: (f: Facts, factText: string) => boolean
}

const has = (re: RegExp) => (_f: Facts, t: string) => re.test(t)

export const CLAIM_RULES: ClaimRule[] = [
  { label: "eco-friendly / green", re: /\b(eco[- ]?friendly|eco|environmentally friendly|green choice|kind to the planet|planet[- ]saving|planet[- ]friendly|save the oceans?)\b/i, backed: () => false },
  { label: "sustainable", re: /\bsustainabl[ey]\b/i, backed: has(/\bsustainabl/i) },
  { label: "natural", re: /\bnatural(ly)?\b/i, backed: has(/\bnatural\b/i) },
  { label: "organic", re: /\borganic\b/i, backed: has(/\borganic\b/i) },
  { label: "recycled", re: /\brecycled\b/i, backed: has(/\brecycled\b/i) },
  { label: "recyclable", re: /\brecyclable\b/i, backed: has(/\brecyclable\b/i) },
  { label: "biodegradable / compostable", re: /\b(biodegradable|compostable)\b/i, backed: has(/\b(biodegradable|compostable)\b/i) },
  { label: "plastic-free", re: /\bplastic[- ]free\b/i, backed: has(/\bplastic[- ]free\b/i) },
  { label: "carbon neutral / net zero", re: /\b(carbon[- ]neutral|net[- ]zero|carbon[- ]negative)\b/i, backed: () => false },
  { label: "ethical", re: /\bethical(ly)?\b/i, backed: has(/\bethical/i) },
  { label: "vegan", re: /\bvegan\b/i, backed: has(/\bvegan\b/i) },
  { label: "non-toxic", re: /\bnon[- ]toxic\b/i, backed: has(/\bnon[- ]toxic\b/i) },
  { label: "handmade", re: /\b(hand[- ]?made|hand[- ]?woven|hand[- ]?crafted|hand[- ]?thrown|hand[- ]?poured|hand[- ]?printed|by hand)\b/i, backed: has(/\b(by hand|hand[- ]?(made|woven|crafted|thrown|poured|printed))\b/i) },
  { label: "lasts forever", re: /\b(last(s)? (a lifetime|forever)|indestructible|unbreakable)\b/i, backed: () => false },
  { label: "best-selling", re: /\b(best[- ]?sell(ing|er)|most popular|customer favourite)\b/i, backed: () => false },
]

const PLACES = /\b(?:[Mm]ade|[Ww]oven|[Pp]rinted|[Pp]oured|[Tt]hrown|[Ss]ourced|[Gg]rown) in ([A-Z][a-zA-Z-]+(?: [A-Z][a-zA-Z-]+)?)/g
const US_SPELLING: [RegExp, string][] = [
  [/\bcolor(s|ed|ful)?\b/i, "colour"],
  [/\bgray\b/i, "grey"],
  [/\bcenter(s|piece)?\b/i, "centre"],
  [/\bfavorite\b/i, "favourite"],
  [/\bfiber\b/i, "fibre"],
  [/\baluminum\b/i, "aluminium"],
  [/\bjewelry\b/i, "jewellery"],
]

/** What can back a claim: material, origin, maker and the evidenced claims (not colour names like "natural"). */
export function claimBasis(f: Facts): string {
  return [f.material, f.madeIn && `made in ${f.madeIn}`, f.madeBy, ...(f.details ?? []), ...(f.claims ?? []).map((c) => c.claim)].filter(Boolean).join(" . ")
}

export function factText(f: Facts): string {
  return [f.material, f.dimensions, f.colour, f.care, f.madeIn && `made in ${f.madeIn}`, f.madeBy, ...(f.details ?? []), ...(f.claims ?? []).map((c) => c.claim)].filter(Boolean).join(" . ")
}

export const proposalText = (p: Pick<Proposal, "paragraphs" | "bullets">) => [...p.paragraphs, ...p.bullets.map((b) => `- ${b}`)].join("\n\n")

const wordCount = (s: string) => (s.match(/[A-Za-z0-9'’]+/g) ?? []).length

/** Flags for a description. `full` adds the voice checks that only make sense for a new draft (length, size, care). */
export function checkDescription(text: string, product: Product, opts: { full?: boolean; prose?: string } = {}): ClaimFlag[] {
  const flags: ClaimFlag[] = []
  const ft = factText(product.facts)
  const basis = claimBasis(product.facts)
  // A colour name ("indigo on natural") isn't a claim.
  const claimText = product.facts.colour ? text.replace(new RegExp(product.facts.colour.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&"), "gi"), "") : text
  for (const r of CLAIM_RULES) {
    const m = r.re.exec(claimText)
    if (m && !r.backed(product.facts, basis)) flags.push({ kind: "unsupported-claim", text: `Claims "${m[0]}" (${r.label}), and nothing in the product facts backs it.` })
  }
  for (const m of text.matchAll(PLACES)) {
    const place = m[1]
    if (!new RegExp(`\\b${place}\\b`, "i").test(ft)) flags.push({ kind: "unsupported-claim", text: `Says "${m[0]}", but the product facts don't say where it's made.` })
  }
  for (const w of VOICE.banned) {
    if (new RegExp(`\\b${w.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "i").test(text)) flags.push({ kind: "banned-word", text: `Uses "${w}", which the brand voice avoids.` })
  }
  const sup = /\b(perfect|iconic|ultimate|world[- ]class|finest)\b/i.exec(text)
  if (sup) flags.push({ kind: "superlative", text: `Uses "${sup[0]}". Say what makes it good instead.` })
  if (/!/.test(text)) flags.push({ kind: "exclamation", text: "Has an exclamation mark; the brand voice doesn't use them." })
  if (/£\s?\d|\b\d+\s?%\s?off\b|\b(sale|discount|bargain|reduced)\b/i.test(text)) flags.push({ kind: "price", text: "Mentions price or a discount; prices belong on the price field, not the description." })
  for (const [re, uk] of US_SPELLING) {
    const m = re.exec(text)
    if (m) flags.push({ kind: "spelling", text: `"${m[0]}" is US spelling; the shop writes "${uk}".` })
  }
  if (opts.full) {
    const prose = opts.prose ?? text
    const n = wordCount(prose)
    if (n < VOICE.minWords || n > VOICE.maxWords) flags.push({ kind: "length", text: `${n} words of prose; the brand voice asks for ${VOICE.minWords} to ${VOICE.maxWords}.` })
    const nums = product.facts.dimensions.match(/\d+(\.\d+)?/g) ?? []
    if (nums.length && !nums.every((x) => text.includes(x))) flags.push({ kind: "missing-size", text: `Doesn't give the size (${product.facts.dimensions}).` })
    const careWord = product.facts.care.split(/[;,]/)[0].toLowerCase().split(" ").slice(0, 2).join(" ")
    if (!text.toLowerCase().includes(careWord)) flags.push({ kind: "missing-care", text: `Doesn't include the care instructions (${product.facts.care}).` })
  }
  return flags
}
