import { randomBytes, randomUUID } from "node:crypto"
import { z } from "zod"
import { CHECKOUTS, SENT_BEFORE } from "@/content/checkouts"
import { SHOP } from "@/content/shop"
import { json, limited, readBody } from "@/lib/guard"
import { API_VERSION } from "@/lib/shopify"
import { memoryStore, processWebhook, signBody } from "@/lib/webhooks"

/** A throwaway signing key made when this server instance starts. It never leaves the server and signs nothing real. */
const DEMO_KEY = randomBytes(32).toString("hex")

const Body = z.object({
  topic: z.enum(["customers/data_request", "customers/redact", "shop/redact", "app/uninstalled"]),
  payload: z.string().min(2).max(8000),
  tamper: z.boolean().default(false),
  replay: z.boolean().default(false),
})

/**
 * Sandbox: signs the payload the way Shopify does (HMAC-SHA256 of the raw body, base64), optionally changes it after
 * signing, then hands it to the same processWebhook the real endpoint uses, against a fresh copy of the sandbox shop's
 * data. Nothing is stored between requests.
 */
export async function POST(req: Request) {
  const raw = await readBody(req, 16_000)
  if (raw instanceof Response) return raw
  const parsed = Body.safeParse((() => { try { return JSON.parse(raw) } catch { return null } })())
  if (!parsed.success) return json({ error: "Send { topic, payload, tamper?, replay? }." }, 400)
  const lim = limited(req, "webhookDemo")
  if (lim) return lim
  const { topic, payload, tamper, replay } = parsed.data
  const hmac = signBody(payload, DEMO_KEY)
  let body = payload
  if (tamper) {
    const swapped = payload.replace(/("email"\s*:\s*")([^"]*)(")/, (_m, a, _e, c) => `${a}someone.else@example.net${c}`)
    body = swapped !== payload ? swapped : `${payload} `
  }
  const headers = new Headers({
    "content-type": "application/json",
    "x-shopify-topic": topic,
    "x-shopify-hmac-sha256": hmac,
    "x-shopify-shop-domain": SHOP.myshopify,
    "x-shopify-api-version": API_VERSION(),
    "x-shopify-webhook-id": randomUUID(),
    "x-shopify-triggered-at": new Date().toISOString(),
  })
  const store = memoryStore()
  store.set(SHOP.myshopify, { checkouts: CHECKOUTS, log: SENT_BEFORE })
  const seen = new Set<string>()
  const before = { checkouts: CHECKOUTS.length, messages: SENT_BEFORE.length }
  const first = processWebhook(body, headers, { secrets: [DEMO_KEY], store, seen })
  const second = replay ? processWebhook(body, headers, { secrets: [DEMO_KEY], store, seen }) : null
  const after = store.get(SHOP.myshopify)
  return json({
    sandbox: true,
    request: { headers: Object.fromEntries(headers.entries()), body, tampered: tamper },
    outcome: first,
    replay: second,
    held: { before, after: { checkouts: after.checkouts.length, messages: after.log.length } },
  })
}
