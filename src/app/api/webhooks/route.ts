import { json, limited } from "@/lib/guard"
import { held, seenWebhooks } from "@/lib/server-state"
import { forgetShop } from "@/lib/shopify"
import { processWebhook } from "@/lib/webhooks"

/**
 * Shopify's webhook endpoint, including the three mandatory compliance topics (customers/data_request,
 * customers/redact, shop/redact). HMAC-checked over the raw body before anything is parsed; 401 when it fails. The
 * response never echoes customer data.
 */
export async function POST(req: Request) {
  const lim = limited(req, "webhook")
  if (lim) return lim
  const raw = await req.text()
  if (raw.length > 1_000_000) return json({ ok: false, error: "Too large." }, 413)
  const out = processWebhook(raw, req.headers, {
    secrets: [process.env.SHOPIFY_API_SECRET ?? "", process.env.SHOPIFY_API_SECRET_PREVIOUS ?? ""],
    store: held,
    seen: seenWebhooks,
    onUninstall: forgetShop,
  })
  const { ok, error, topic, duplicate, summary } = out.body
  return json({ ok, error, topic, duplicate, summary }, out.status)
}
