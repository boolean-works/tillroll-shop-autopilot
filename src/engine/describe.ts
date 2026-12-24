import { SHOP } from "@/content/shop"
import type { Product, Proposal } from "./types"

const SHOP_NAME = SHOP.name

/**
 * The non-AI writer: a description assembled only from the product's facts, in the shop's voice. It is plainer than
 * Claude's, and it never says anything the facts don't.
 */
const USES: Record<string, string> = {
  Ceramics: "It's made for everyday use rather than for best, and it sits happily alongside the rest of our stoneware. Expect small variations in the glaze from one piece to the next.",
  Textiles: "It's one of those things you'll reach for every day. The colour sits easily with the rest of the room, so it works on its own or mixed with other textiles from the shop.",
  Lighting: "It suits a living room, a hallway or a bedroom, and it's a simple way to change how a room feels in the evening. Check the fitting details below before you order.",
  Candles: "Put it on the table in the evening when the day winds down, or when friends come round. Keep candles away from draughts so they burn evenly, and never leave one burning in an empty room.",
  Glassware: "It's made for everyday use, not one to save for best. Put it out for a weekday supper or a weekend lunch in the garden. It's a good one to give as a present, too.",
  Kitchen: "It's a hard-working piece for the kitchen that looks good left out on the side between uses. It's the kind of thing you'll pick up every day.",
  Baskets: "Use it for throws, toys, logs, plants or laundry, wherever the clutter gathers. It's light enough to carry from room to room, and the open top makes it quick to tidy into.",
  Garden: "It suits a sunny windowsill as well as a balcony or back step. Pair it with a plant from the market and it's an easy present. Check the size below against your plant before you order.",
  Prints: "It's a piece of Brighton for a hallway, a bedroom or a friend who has moved away. Choose a simple frame and let the picture do the work.",
  Living: "It's a small, useful thing that makes the front door feel looked after. Give it a shake every so often and it'll keep doing its job. Check the size below against your doorway before you order.",
}

const sentence = (s: string) => {
  const t = s.trim().replace(/\.$/, "")
  return t ? `${t[0].toUpperCase()}${t.slice(1)}.` : ""
}
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** "Brass candle holders, pair" → "a pair of brass candle holders"; keeps proper nouns ("West Pier") as they are. */
export function nounPhrase(title: string): string {
  const m = title.match(/^(.*), (pair|set of (\d+)|A\d)$/i)
  let base = m ? m[1] : title
  const rest = base.split(" ").slice(1)
  const proper = rest.some((w) => /^[A-Z]/.test(w))
  if (!proper) base = lowerFirst(base)
  if (m && /^pair$/i.test(m[2])) return `a pair of ${base}`
  if (m && m[3]) return `a set of ${m[3]} ${base}`
  if (m && /^A\d$/i.test(m[2])) return `an ${m[2].toUpperCase()} ${base}`
  return `${/^[aeiou]/i.test(base) ? "an" : "a"} ${base}`
}

export function templateProposal(product: Product): Proposal {
  const f = product.facts
  const name = nounPhrase(product.title)
  const lowerTitle = product.title.toLowerCase()
  const colour = f.colour && !lowerTitle.includes(f.colour.toLowerCase()) && !f.material.toLowerCase().includes(f.colour.toLowerCase()) ? ` in ${lowerFirst(f.colour)}` : ""
  const made = f.madeIn && !f.madeBy ? `Made in ${f.madeIn} from ${lowerFirst(f.material)}.` : `Made from ${lowerFirst(f.material)}.`
  const claims = (f.claims ?? []).filter((c) => !(f.madeBy && /by hand|brighton/i.test(c.claim)) && !(f.madeIn && c.claim.includes(f.madeIn)))
  const p1 = [`${sentence(name)}`.replace(/\.$/, `${colour}.`), made, f.madeBy ? sentence(f.madeBy) : "", ...claims.map((c) => sentence(c.claim)), ...(f.details ?? []).map(sentence)]
  const p2 = [USES[product.productType] ?? "", `It measures ${f.dimensions}.`, sentence(`Care: ${lowerFirst(f.care)}`)]
  const bullets = [`Size: ${f.dimensions}`, `Material: ${f.material}`, ...(f.colour ? [`Colour: ${f.colour}`] : []), `Care: ${f.care}`]
  return {
    productId: product.id,
    paragraphs: [p1.filter(Boolean).join(" "), p2.filter(Boolean).join(" ")],
    bullets,
    seoTitle: `${product.title} | ${SHOP_NAME}`.slice(0, 70),
    seoDescription: `${sentence(name)} ${made} ${f.dimensions}.`.slice(0, 160),
    source: "template",
    note: null,
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

/** The HTML that would be written to Shopify's descriptionHtml. Built here from plain text, so nothing is injected. */
export function proposalHtml(p: Pick<Proposal, "paragraphs" | "bullets">): string {
  return [...p.paragraphs.map((x) => `<p>${esc(x)}</p>`), p.bullets.length ? `<ul>${p.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""].join("")
}
