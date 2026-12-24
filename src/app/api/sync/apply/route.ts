import { parseStockCsv } from "@/engine/csv"
import { applyPlan, planSync } from "@/engine/stock"
import { authError, caller } from "@/lib/auth"
import { json, limited, readBody } from "@/lib/guard"
import { syncBases } from "@/lib/server-state"
import { readSheet, sheetsEnabled, writeSheet } from "@/lib/sheets"
import { fetchLevels, setAvailable } from "@/lib/shopify"
import { SyncBody, sandboxApply } from "@/lib/syncio"

/**
 * Applies a sync. The plan is worked out again here from fresh reads (the browser's copy is never trusted), review
 * items are applied only where a person sent a number, and Shopify writes carry changeFromQuantity, so a sale that lands
 * mid-sync makes the write fail rather than be overwritten. The public demo gets the result back for its sandbox.
 */
export async function POST(req: Request) {
  const raw = await readBody(req, 400_000)
  if (raw instanceof Response) return raw
  const parsed = SyncBody.safeParse((() => { try { return JSON.parse(raw || "{}") } catch { return null } })())
  if (!parsed.success) return json({ error: "Send { csv, shopify?, base?, decisions }." }, 400)
  const lim = limited(req, "sync")
  if (lim) return lim
  try {
    const who = await caller(req)
    if (who.kind === "sandbox") {
      const out = sandboxApply(parsed.data)
      return "error" in out ? json(out, 400) : json({ sandbox: true, ...out })
    }
    const location = process.env.SHOPIFY_LOCATION_ID
    if (!location) return json({ error: "Set SHOPIFY_LOCATION_ID." }, 503)
    const levels = await fetchLevels(who.shop, who.accessToken, location)
    const sheetText = sheetsEnabled() ? (await readSheet()).map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n") : parsed.data.csv
    const csv = parseStockCsv(sheetText)
    const shopify = Object.fromEntries(Object.entries(levels).map(([sku, l]) => [sku, l.qty]))
    const channel = Object.fromEntries(csv.rows.map((r) => [r.sku, r.qty]))
    const plan = planSync(syncBases.get(who.shop) ?? {}, shopify, channel)
    const applied = applyPlan(plan, parsed.data.decisions)
    const changes = Object.entries(applied.shopify)
      .filter(([sku, q]) => levels[sku] && levels[sku].qty !== q)
      .map(([sku, quantity]) => ({ inventoryItemId: levels[sku].itemId, quantity, changeFromQuantity: levels[sku].qty }))
    const key = `${who.shop}-${Date.now()}`
    if (changes.length) await setAvailable(who.shop, who.accessToken, location, changes, key)
    let sheetRows = 0
    if (sheetsEnabled()) sheetRows = await writeSheet(Object.entries({ ...channel, ...applied.channel }).map(([sku, qty]) => ({ sku, qty })))
    syncBases.set(who.shop, { ...(syncBases.get(who.shop) ?? {}), ...applied.base })
    return json({ sandbox: false, shopifyWrites: changes.length, sheetRows, held: applied.held })
  } catch (e) {
    return authError(e)
  }
}
