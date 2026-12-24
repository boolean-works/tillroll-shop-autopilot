import { createHmac, timingSafeEqual } from "node:crypto"
import type { SentLog } from "@/engine/recovery"
import type { Checkout } from "@/engine/types"

/**
 * Shopify webhook verification: the X-Shopify-Hmac-Sha256 header is the base64 HMAC-SHA256 of the raw request body,
 * keyed with the app's client secret. Compare in constant time, before parsing the JSON.
 */
export function signBody(raw: string, secret: string): string {
  return createHmac("sha256", secret).update(raw, "utf8").digest("base64")
}

export function verifyHmac(raw: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false
  const want = Buffer.from(signBody(raw, secret), "base64")
  let got: Buffer
  try {
    got = Buffer.from(header, "base64")
  } catch {
    return false
  }
  return got.length === want.length && timingSafeEqual(got, want)
}

export const COMPLIANCE_TOPICS = ["customers/data_request", "customers/redact", "shop/redact"] as const
export const APP_TOPICS = ["app/uninstalled", "orders/create", "checkouts/update", "inventory_levels/update", "products/update"] as const
export type Topic = (typeof COMPLIANCE_TOPICS)[number] | (typeof APP_TOPICS)[number]

/** What the app holds about customers: its WhatsApp consent ledger and the recovery messages it sent. */
export interface HeldData {
  checkouts: Checkout[]
  log: SentLog[]
}

export interface ComplianceResult {
  topic: string
  summary: string
  /** For a data request: everything the app holds about that customer, for the merchant to pass on. */
  report?: { whatsappConsent: Checkout["whatsapp"][]; messages: SentLog[]; checkouts: string[] }
  /** For a redaction: what was deleted. */
  deleted?: { checkouts: string[]; messages: number }
  remaining?: HeldData
}

type Payload = { shop_domain?: string; customer?: { id?: number; email?: string; phone?: string }; orders_requested?: number[]; orders_to_redact?: number[] }

const matches = (c: Checkout, who: Payload["customer"]) =>
  Boolean(who && ((who.email && c.customer.email.toLowerCase() === who.email.toLowerCase()) || (who.phone && c.customer.phone && c.customer.phone.replace(/\s/g, "") === who.phone.replace(/\s/g, ""))))

/** The three mandatory compliance webhooks, against the data the app holds. */
export function handleCompliance(topic: string, payload: Payload, held: HeldData): ComplianceResult {
  if (topic === "customers/data_request") {
    const mine = held.checkouts.filter((c) => matches(c, payload.customer))
    const ids = new Set(mine.map((c) => c.id))
    return {
      topic,
      summary: mine.length ? `Found ${mine.length} checkout(s) for this customer. The report goes to the merchant to send on.` : "The app holds nothing about this customer.",
      report: { whatsappConsent: mine.map((c) => c.whatsapp).filter(Boolean), messages: held.log.filter((l) => ids.has(l.checkoutId)), checkouts: [...ids] },
      remaining: held,
    }
  }
  if (topic === "customers/redact") {
    const mine = held.checkouts.filter((c) => matches(c, payload.customer))
    const ids = new Set(mine.map((c) => c.id))
    const log = held.log.filter((l) => !ids.has(l.checkoutId))
    return {
      topic,
      summary: mine.length ? `Deleted ${mine.length} checkout(s), the WhatsApp consent record and ${held.log.length - log.length} message record(s) for this customer.` : "The app held nothing about this customer.",
      deleted: { checkouts: [...ids], messages: held.log.length - log.length },
      remaining: { checkouts: held.checkouts.filter((c) => !ids.has(c.id)), log },
    }
  }
  if (topic === "shop/redact") {
    return {
      topic,
      summary: `Deleted everything held for ${payload.shop_domain ?? "the shop"}: ${held.checkouts.length} checkout(s) and ${held.log.length} message record(s).`,
      deleted: { checkouts: held.checkouts.map((c) => c.id), messages: held.log.length },
      remaining: { checkouts: [], log: [] },
    }
  }
  return { topic, summary: "Not a compliance topic." }
}

/** What the server holds per shop. In memory per instance here; a real install uses a database. */
export interface HeldStore {
  get(shop: string): HeldData
  set(shop: string, data: HeldData): void
  forget(shop: string): void
}

export function memoryStore(): HeldStore {
  const m = new Map<string, HeldData>()
  return {
    get: (shop) => m.get(shop) ?? { checkouts: [], log: [] },
    set: (shop, data) => void m.set(shop, data),
    forget: (shop) => void m.delete(shop),
  }
}

export interface WebhookOutcome {
  status: number
  body: { ok: boolean; error?: string; topic?: string; duplicate?: boolean; summary?: string; result?: ComplianceResult }
}

/**
 * One webhook delivery, as Shopify sends it. Order: secret configured, HMAC over the raw bytes (current secret, then the
 * previous one during a rotation), JSON object, duplicate check on X-Shopify-Webhook-Id, then the topic. Shopify needs a
 * 2xx within 5 seconds and a 401 for a bad HMAC; compliance actions must finish within 30 days.
 */
export function processWebhook(
  raw: string,
  headers: Headers,
  ctx: { secrets: string[]; store: HeldStore; seen: Set<string>; onUninstall?: (shop: string) => void },
): WebhookOutcome {
  const secrets = ctx.secrets.filter(Boolean)
  if (!secrets.length) return { status: 503, body: { ok: false, error: "Webhooks are off: SHOPIFY_API_SECRET is not set." } }
  const hmac = headers.get("x-shopify-hmac-sha256")
  if (!secrets.some((s) => verifyHmac(raw, hmac, s))) return { status: 401, body: { ok: false, error: "HMAC check failed." } }
  let payload: Payload
  try {
    if (!raw.trimStart().startsWith("{")) throw new Error()
    payload = JSON.parse(raw)
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error()
  } catch {
    return { status: 401, body: { ok: false, error: "The body is not a JSON object." } }
  }
  const topic = headers.get("x-shopify-topic") ?? ""
  const shop = headers.get("x-shopify-shop-domain") ?? payload.shop_domain ?? ""
  const id = headers.get("x-shopify-webhook-id")
  if (id) {
    if (ctx.seen.has(id)) return { status: 200, body: { ok: true, topic, duplicate: true, summary: "Already handled this delivery (same X-Shopify-Webhook-Id)." } }
    ctx.seen.add(id)
    if (ctx.seen.size > 10_000) ctx.seen.delete(ctx.seen.values().next().value as string)
  }
  if ((COMPLIANCE_TOPICS as readonly string[]).includes(topic)) {
    const result = handleCompliance(topic, payload, ctx.store.get(shop))
    if (topic === "shop/redact") ctx.store.forget(shop)
    else if (result.remaining) ctx.store.set(shop, result.remaining)
    return { status: 200, body: { ok: true, topic, summary: result.summary, result } }
  }
  if (topic === "app/uninstalled") {
    ctx.onUninstall?.(shop)
    return { status: 200, body: { ok: true, topic, summary: "Access token dropped. Shop data is deleted when shop/redact arrives (48 hours later), and within 30 days at most." } }
  }
  return { status: 200, body: { ok: true, topic, summary: "Received." } }
}
