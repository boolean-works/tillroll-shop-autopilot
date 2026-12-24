import { z } from "zod"
import { CATALOGUE } from "@/content/catalogue"
import { checkDescription, proposalText } from "@/engine/claims"
import { templateProposal } from "@/engine/describe"
import type { ClaimFlag, Product, Proposal } from "@/engine/types"
import { authError, caller } from "@/lib/auth"
import { claudeEnabled, claudeProposal } from "@/lib/claude"
import { json, limited, readBody } from "@/lib/guard"
import { fetchProducts } from "@/lib/shopify"

const Body = z.object({ ids: z.array(z.string().max(120)).min(1).max(6), writer: z.enum(["template", "claude"]).default("template") })

/**
 * Drafts descriptions for up to six products. Never publishes: drafts go back to the review screen. The AI writer runs
 * only when ANTHROPIC_API_KEY is set; otherwise the honest template writer drafts from the product facts, and the
 * response says so.
 */
export async function POST(req: Request) {
  const raw = await readBody(req, 16_000)
  if (raw instanceof Response) return raw
  const parsed = Body.safeParse((() => { try { return JSON.parse(raw) } catch { return null } })())
  if (!parsed.success) return json({ error: "Send { ids: [up to 6 product ids], writer: 'template' | 'claude' }." }, 400)
  const { ids, writer } = parsed.data
  const lim = limited(req, "describe", ids.length)
  if (lim) return lim

  let products: Product[]
  let shopify = false
  try {
    const who = await caller(req)
    if (who.kind === "shopify") {
      shopify = true
      products = (await fetchProducts(who.shop, who.accessToken)).products
    } else products = CATALOGUE
  } catch (e) {
    return authError(e)
  }
  const chosen = ids.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => Boolean(p))
  if (!chosen.length) return json({ error: "None of those products were found." }, 404)

  const useClaude = writer === "claude" && claudeEnabled()
  if (useClaude) {
    const lim2 = limited(req, "claude", chosen.length)
    if (lim2) return lim2
  }
  const drafts: { productId: string; proposal: Proposal; flags: ClaimFlag[]; error?: string }[] = []
  for (const p of chosen) {
    if (useClaude) {
      try {
        drafts.push({ productId: p.id, ...(await claudeProposal(p)) })
        continue
      } catch (e) {
        const proposal = templateProposal(p)
        drafts.push({ productId: p.id, proposal, flags: checkDescription(proposalText(proposal), p, { full: true, prose: proposal.paragraphs.join(" ") }), error: `The AI writer failed (${e instanceof Error ? e.message : "error"}), so this is the template draft.` })
        continue
      }
    }
    const proposal = templateProposal(p)
    drafts.push({ productId: p.id, proposal, flags: checkDescription(proposalText(proposal), p, { full: true, prose: proposal.paragraphs.join(" ") }) })
  }
  return json({
    writer: useClaude ? "claude" : "template",
    shopify,
    notice:
      writer === "claude" && !useClaude
        ? "The AI writer is off on this demo (no ANTHROPIC_API_KEY is set), so these drafts come from the template writer, which only uses the product facts."
        : null,
    drafts,
  })
}
