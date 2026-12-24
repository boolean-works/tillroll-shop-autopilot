import { z } from "zod"
import { productById } from "@/content/catalogue"
import { checkDescription, proposalText } from "@/engine/claims"
import { proposalHtml } from "@/engine/describe"
import type { Product } from "@/engine/types"
import { authError, caller } from "@/lib/auth"
import { json, limited, readBody } from "@/lib/guard"
import { fetchProducts, publishDescription } from "@/lib/shopify"

const Body = z.object({
  productId: z.string().max(120),
  paragraphs: z.array(z.string().max(1500)).min(1).max(5),
  bullets: z.array(z.string().max(200)).max(8),
  approvedBy: z.string().min(1).max(80),
})

/** Kinds that stop a publish even after approval: claims the facts don't back, banned words, prices in the copy. */
const BLOCKING = new Set(["unsupported-claim", "banned-word", "price"])

/**
 * Publishes one approved description. A person must have approved it (approvedBy), and it is checked again here: a
 * claim the product facts don't back still blocks it. The public demo gets the checked HTML back and keeps the publish
 * in the browser's sandbox catalogue; only a real Shopify caller writes to Shopify (productUpdate).
 */
export async function POST(req: Request) {
  const raw = await readBody(req, 24_000)
  if (raw instanceof Response) return raw
  const parsed = Body.safeParse((() => { try { return JSON.parse(raw) } catch { return null } })())
  if (!parsed.success) return json({ error: "Send { productId, paragraphs, bullets, approvedBy }." }, 400)
  const lim = limited(req, "publish")
  if (lim) return lim
  const { productId, paragraphs, bullets } = parsed.data
  try {
    const who = await caller(req)
    let product: Product | null
    if (who.kind === "shopify") product = (await fetchProducts(who.shop, who.accessToken)).products.find((p) => p.id === productId) ?? null
    else product = productById(productId)
    if (!product) return json({ error: "Product not found." }, 404)
    const flags = checkDescription(proposalText({ paragraphs, bullets }), product, { full: true, prose: paragraphs.join(" ") })
    const blocking = flags.filter((f) => BLOCKING.has(f.kind))
    if (blocking.length) return json({ error: "Still has problems the reviewer must fix first.", flags: blocking }, 422)
    const descriptionHtml = proposalHtml({ paragraphs, bullets })
    if (who.kind === "sandbox") return json({ sandbox: true, published: false, descriptionHtml, flags })
    await publishDescription(who.shop, who.accessToken, product.id, descriptionHtml)
    return json({ sandbox: false, published: true, descriptionHtml, flags })
  } catch (e) {
    return authError(e)
  }
}
