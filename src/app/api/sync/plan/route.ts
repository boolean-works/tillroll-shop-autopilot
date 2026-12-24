import { planSync } from "@/engine/stock"
import { parseStockCsv } from "@/engine/csv"
import { authError, caller } from "@/lib/auth"
import { json, limited, readBody } from "@/lib/guard"
import { readSheet, sheetsEnabled } from "@/lib/sheets"
import { fetchLevels } from "@/lib/shopify"
import { syncBases } from "@/lib/server-state"
import { SyncBody, sandboxPlan } from "@/lib/syncio"

/**
 * Plans a stock sync between Shopify and the second channel (a CSV, or a Google Sheet when one is connected). Plans
 * only: nothing is written here. Conflicts (an oversell, both sides up, a swing big enough to be a typo) come back as
 * "review" for a person to decide.
 */
export async function POST(req: Request) {
  const raw = await readBody(req, 400_000)
  if (raw instanceof Response) return raw
  const parsed = SyncBody.safeParse((() => { try { return JSON.parse(raw || "{}") } catch { return null } })())
  if (!parsed.success) return json({ error: "Send { csv, shopify?, base? } with whole-number quantities." }, 400)
  const lim = limited(req, "sync")
  if (lim) return lim
  try {
    const who = await caller(req)
    if (who.kind === "sandbox") return json({ sandbox: true, ...sandboxPlan(parsed.data) })
    const location = process.env.SHOPIFY_LOCATION_ID
    if (!location) return json({ error: "Set SHOPIFY_LOCATION_ID to the location the second channel mirrors." }, 503)
    const levels = await fetchLevels(who.shop, who.accessToken, location)
    const sheetText = sheetsEnabled() ? (await readSheet()).map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n") : parsed.data.csv
    const csv = parseStockCsv(sheetText)
    const shopify = Object.fromEntries(Object.entries(levels).map(([sku, l]) => [sku, l.qty]))
    const plan = planSync(syncBases.get(who.shop) ?? {}, shopify, Object.fromEntries(csv.rows.map((r) => [r.sku, r.qty])))
    return json({ sandbox: false, csv, plan })
  } catch (e) {
    return authError(e)
  }
}
