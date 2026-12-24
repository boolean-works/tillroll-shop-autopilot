import type { SyncAction } from "./types"

export interface SyncRules {
  /** A change bigger than this many units on one side since the last sync waits for a person (likely a typo). */
  maxSwing: number
}

export const DEFAULT_RULES: SyncRules = { maxSwing: 25 }

type Counts = Record<string, number>

/**
 * Three-way stock sync. `base` is what both sides agreed at the last sync. Each side's change since then is a sale
 * (down) or a restock (up). One side changed: copy it across. Both changed: add both changes to the base, because
 * both channels sell from the same shelf. A person decides when the result is below zero (oversold), when both sides
 * went up (a delivery counted twice?), or when a change is suspiciously large. SKUs on one side only are listed, never
 * created.
 */
export function planSync(base: Counts, shopify: Counts, channel: Counts, rules: SyncRules = DEFAULT_RULES): SyncAction[] {
  const out: SyncAction[] = []
  const skus = [...new Set([...Object.keys(shopify), ...Object.keys(channel)])].sort()
  for (const sku of skus) {
    const s = shopify[sku]
    const c = channel[sku]
    if (s === undefined) {
      out.push({ kind: "unmatched", sku, side: "channel", why: "On the stall sheet but not in Shopify. Check the SKU; nothing is created automatically." })
      continue
    }
    if (c === undefined) {
      out.push({ kind: "unmatched", sku, side: "shopify", why: "In Shopify but missing from the stall sheet. Add a row to sync it." })
      continue
    }
    const b = base[sku]
    if (b === undefined) {
      if (s === c) out.push({ kind: "in-sync", sku, qty: s })
      else out.push({ kind: "review", sku, shopify: s, channel: c, base: NaN, suggested: Math.min(s, c), why: "First sync for this SKU and the two sides disagree. The lower count is suggested." })
      continue
    }
    const ds = s - b
    const dc = c - b
    if (Math.abs(ds) > rules.maxSwing || Math.abs(dc) > rules.maxSwing) {
      const side = Math.abs(dc) > rules.maxSwing ? `the stall sheet moved ${signed(dc)}` : `Shopify moved ${signed(ds)}`
      out.push({ kind: "review", sku, shopify: s, channel: c, base: b, suggested: null, why: `Since the last sync ${side}, more than ${rules.maxSwing} units. Possibly a typo, so a person checks it.` })
      continue
    }
    if (ds === 0 && dc === 0) out.push({ kind: "in-sync", sku, qty: s })
    else if (dc === 0) out.push({ kind: "push-to-channel", sku, from: c, to: s, why: `${describe(ds)} in Shopify since the last sync.` })
    else if (ds === 0) out.push({ kind: "push-to-shopify", sku, from: s, to: c, why: `${describe(dc)} at the stall since the last sync.` })
    else if (ds > 0 && dc > 0) out.push({ kind: "review", sku, shopify: s, channel: c, base: b, suggested: Math.max(s, c), why: `Both sides went up (Shopify ${signed(ds)}, stall ${signed(dc)}). Was one delivery entered twice?` })
    else {
      const merged = b + ds + dc
      if (merged < 0) out.push({ kind: "review", sku, shopify: s, channel: c, base: b, suggested: 0, why: `Oversold by ${-merged}: Shopify ${signed(ds)} and the stall ${signed(dc)} from ${b}. Contact the later buyer.` })
      else out.push({ kind: "merge", sku, shopify: s, channel: c, to: merged, why: `Shopify ${signed(ds)} and the stall ${signed(dc)} from ${b}: both changes applied.` })
    }
  }
  return out
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
const describe = (d: number) => (d < 0 ? `${-d} sold` : `${d} added`)

/** What each side should be set to once the plan (with any review decisions) is applied, and the new baseline. */
export function applyPlan(actions: SyncAction[], decisions: Record<string, number> = {}): { shopify: Counts; channel: Counts; base: Counts; held: string[] } {
  const shopify: Counts = {}
  const channel: Counts = {}
  const base: Counts = {}
  const held: string[] = []
  for (const a of actions) {
    let to: number | null = null
    if (a.kind === "in-sync") to = a.qty
    else if (a.kind === "push-to-channel" || a.kind === "push-to-shopify" || a.kind === "merge") to = a.to
    else if (a.kind === "review") to = decisions[a.sku] ?? null
    if (a.kind === "unmatched") continue
    if (to === null) {
      held.push(a.sku)
      continue
    }
    shopify[a.sku] = to
    channel[a.sku] = to
    base[a.sku] = to
  }
  return { shopify, channel, base, held }
}
