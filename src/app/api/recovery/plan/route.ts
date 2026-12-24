import { authError, caller } from "@/lib/auth"
import { json, limited, readBody } from "@/lib/guard"
import { RecoveryBody, planAll, sandboxRecovery } from "@/lib/recoveryio"
import { held } from "@/lib/server-state"
import { fetchCheckouts } from "@/lib/shopify"

/** The reminder plan for every abandoned checkout: per channel, consent first, then quiet hours, the daily cap and expiry. */
export async function POST(req: Request) {
  const raw = await readBody(req, 64_000)
  if (raw instanceof Response) return raw
  const parsed = RecoveryBody.safeParse((() => { try { return JSON.parse(raw || "{}") } catch { return null } })())
  if (!parsed.success) return json({ error: "Send { now?, log? } (sandbox clock within a week of the demo start)." }, 400)
  const lim = limited(req, "recovery")
  if (lim) return lim
  try {
    const who = await caller(req)
    if (who.kind === "sandbox") return json({ sandbox: true, now: parsed.data.now, rows: sandboxRecovery(parsed.data.now, parsed.data.log) })
    const now = Date.now()
    const checkouts = await fetchCheckouts(who.shop, who.accessToken, new Date(now - 72 * 3600_000).toISOString())
    return json({ sandbox: false, now, rows: planAll(checkouts, now, held.get(who.shop).log) })
  } catch (e) {
    return authError(e)
  }
}
