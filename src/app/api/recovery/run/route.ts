import { emailFor, whatsappFor } from "@/engine/recovery"
import { authError, caller } from "@/lib/auth"
import { emailEnabled, sendEmail } from "@/lib/email"
import { json, limited } from "@/lib/guard"
import { planAll } from "@/lib/recoveryio"
import { held } from "@/lib/server-state"
import { fetchCheckouts, fetchProducts } from "@/lib/shopify"
import { sendTemplate, whatsappEnabled } from "@/lib/whatsapp"

/**
 * Sends the reminders that are due, for a real shop only (unverified). The public demo never sends: its page marks due
 * messages as sent in the browser's sandbox. Consent is checked again from Shopify's current fields at send time.
 */
export async function POST(req: Request) {
  const lim = limited(req, "admin")
  if (lim) return lim
  try {
    const who = await caller(req)
    if (who.kind === "sandbox") return json({ error: "The public demo never sends a message. On the page, 'Mark due messages as sent (sandbox)' records them in your browser only." }, 403)
    const now = Date.now()
    const checkouts = await fetchCheckouts(who.shop, who.accessToken, new Date(now - 72 * 3600_000).toISOString())
    const { products } = await fetchProducts(who.shop, who.accessToken)
    const data = held.get(who.shop)
    const results: { checkoutId: string; step: string; result: string }[] = []
    for (const row of planAll(checkouts, now, data.log)) {
      for (const m of row.messages.filter((x) => x.status === "due")) {
        try {
          if (m.channel === "email") {
            if (!emailEnabled()) { results.push({ checkoutId: m.checkoutId, step: m.step, result: "skipped: email adapter off" }); continue }
            await sendEmail(emailFor(row.checkout, m.step, products), `${m.checkoutId}:${m.step}`)
          } else {
            if (!whatsappEnabled()) { results.push({ checkoutId: m.checkoutId, step: m.step, result: "skipped: WhatsApp adapter off" }); continue }
            await sendTemplate(whatsappFor(row.checkout, products))
          }
          data.log.push({ checkoutId: m.checkoutId, step: m.step, channel: m.channel, at: new Date().toISOString(), sandbox: false })
          if (!data.checkouts.some((c) => c.id === row.checkout.id)) data.checkouts.push(row.checkout)
          results.push({ checkoutId: m.checkoutId, step: m.step, result: "sent" })
          break // one message per customer per run
        } catch (e) {
          results.push({ checkoutId: m.checkoutId, step: m.step, result: `failed: ${e instanceof Error ? e.message : "error"}` })
        }
      }
    }
    held.set(who.shop, data)
    return json({ sandbox: false, results })
  } catch (e) {
    return authError(e)
  }
}
