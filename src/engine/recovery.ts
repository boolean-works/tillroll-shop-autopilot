import { SHOP, formatGBP } from "@/content/shop"
import { outsideQuietHours } from "./time"
import type { Channel, Checkout, MarketingState, PlannedMessage, Product } from "./types"

export interface Step {
  id: string
  label: string
  channel: Channel
  afterMin: number
}

export interface RecoveryRules {
  steps: Step[]
  quietStartH: number
  quietEndH: number
  expireAfterH: number
  /** At most one message to a customer in this many hours, across channels. */
  minGapH: number
}

export const DEFAULT_RECOVERY: RecoveryRules = {
  steps: [
    { id: "email-1", label: "Email: you left something behind", channel: "email", afterMin: 60 },
    { id: "whatsapp-1", label: "WhatsApp: basket reminder template", channel: "whatsapp", afterMin: 180 },
    { id: "email-2", label: "Email: last reminder", channel: "email", afterMin: 24 * 60 },
  ],
  quietStartH: 21,
  quietEndH: 8,
  expireAfterH: 72,
  minGapH: 24,
}

export interface SentLog {
  checkoutId: string
  step: string
  channel: Channel
  at: string
  sandbox: boolean
}

const EMAIL_BLOCK: Record<MarketingState, string> = {
  SUBSCRIBED: "",
  NOT_SUBSCRIBED: "hasn't agreed to marketing emails",
  UNSUBSCRIBED: "has unsubscribed from marketing emails",
  PENDING: "hasn't confirmed their subscription yet (double opt-in pending)",
  INVALID: "has an email address Shopify marks as invalid",
}

/**
 * The recovery plan for one checkout. Consent is checked per channel, and checked again at send time: an email only
 * when Shopify's email marketing state is SUBSCRIBED; WhatsApp only when Shopify's WhatsApp marketing consent is SUBSCRIBED.
 * No messages in quiet hours (UK time), one message per customer per day at most, none once the order is placed,
 * none after 72 hours.
 */
export function planRecovery(co: Checkout, now: number, log: SentLog[], rules: RecoveryRules = DEFAULT_RECOVERY): PlannedMessage[] {
  const created = Date.parse(co.createdAt)
  const completed = co.completedAt ? Date.parse(co.completedAt) : null
  const first = co.customer.name.split(" ")[0]
  const out: PlannedMessage[] = []
  let lastAt: number | null = null
  for (const step of rules.steps) {
    const sent = log.find((l) => l.checkoutId === co.id && l.step === step.id)
    if (sent) {
      out.push({ checkoutId: co.id, step: step.id, channel: step.channel, dueAt: sent.at, status: "sent", why: sent.sandbox ? "Marked as sent in the sandbox (nothing left this page)." : "Sent." })
      lastAt = Math.max(lastAt ?? 0, Date.parse(sent.at))
      continue
    }
    const base = { checkoutId: co.id, step: step.id, channel: step.channel }
    let due = created + step.afterMin * 60_000
    if (completed !== null) {
      out.push({ ...base, dueAt: new Date(due).toISOString(), status: "skipped", why: "The order was placed, so no reminder." })
      continue
    }
    if (now > created + rules.expireAfterH * 3600_000) {
      out.push({ ...base, dueAt: new Date(due).toISOString(), status: "skipped", why: `The checkout is more than ${rules.expireAfterH} hours old, so reminders stop.` })
      continue
    }
    if (step.channel === "email" && co.emailConsent !== "SUBSCRIBED") {
      out.push({ ...base, dueAt: new Date(due).toISOString(), status: "blocked", why: `No email: ${first} ${EMAIL_BLOCK[co.emailConsent]}.` })
      continue
    }
    if (step.channel === "whatsapp" && (!co.whatsapp || !co.customer.phone)) {
      out.push({ ...base, dueAt: new Date(due).toISOString(), status: "blocked", why: `No WhatsApp: ${first} hasn't opted in to WhatsApp messages from the shop.` })
      continue
    }
    const notes: string[] = []
    if (lastAt !== null && due < lastAt + rules.minGapH * 3600_000) {
      due = lastAt + rules.minGapH * 3600_000
      notes.push(`moved to keep to one message a day`)
    }
    const quiet = outsideQuietHours(due, rules.quietStartH, rules.quietEndH)
    if (quiet !== due) {
      due = quiet
      notes.push(`held until ${rules.quietEndH} am (no messages ${rules.quietStartH - 12} pm to ${rules.quietEndH} am UK time)`)
    }
    if (due > created + rules.expireAfterH * 3600_000) {
      out.push({ ...base, dueAt: new Date(due).toISOString(), status: "skipped", why: `Would fall more than ${rules.expireAfterH} hours after the checkout, so reminders stop.` })
      continue
    }
    out.push({ ...base, dueAt: new Date(due).toISOString(), status: due <= now ? "due" : "scheduled", why: notes.length ? `${notes.join("; ")}.`.replace(/^./, (c) => c.toUpperCase()) : "" })
    lastAt = due
  }
  return out
}

export interface EmailPreview {
  to: string
  subject: string
  text: string
}

export function emailFor(co: Checkout, stepId: string, products: Product[]): EmailPreview {
  const first = co.customer.name.split(" ")[0]
  const items = co.lines.map((l) => {
    const p = products.find((x) => x.id === l.productId)
    return `- ${p?.title ?? "Item"}${l.qty > 1 ? ` x ${l.qty}` : ""}`
  })
  const last = stepId === "email-2"
  return {
    to: co.customer.email,
    subject: last ? "Your basket is still saved" : "You left something in your basket",
    text: [
      `Hi ${first},`,
      last
        ? `Just a last note: the things you picked out at ${SHOP.name} are still in your basket, but we can't hold stock for long.`
        : `You left a few things in your basket at ${SHOP.name}. We've saved them for you:`,
      items.join("\n"),
      `Total: ${formatGBP(co.totalP)}`,
      `Pick up where you left off: ${co.recoveryUrl}`,
      `${SHOP.name}, ${SHOP.area}`,
      `You're getting this because you signed up for emails from us. Unsubscribe: ${co.recoveryUrl.replace(/\/checkouts.*/, "/unsubscribe")}`,
    ].join("\n\n"),
  }
}

export interface WhatsAppPreview {
  to: string
  template: string
  language: string
  category: "MARKETING"
  params: string[]
  body: string
  button: string
}

/** The template as it would be submitted to Meta for approval. Business-initiated messages must use an approved template. */
export const WA_TEMPLATE = {
  name: "basket_reminder",
  language: "en_GB",
  category: "MARKETING" as const,
  body: `Hi {{1}}, you left {{2}} in your basket at ${SHOP.name}. It's saved for you if you'd like to finish your order. Reply STOP to stop these messages.`,
  button: "Finish my order",
}

export function whatsappFor(co: Checkout, products: Product[]): WhatsAppPreview {
  const first = co.customer.name.split(" ")[0]
  const p = products.find((x) => x.id === co.lines[0]?.productId)
  const more = co.lines.length > 1 ? ` and ${co.lines.length - 1} more` : ""
  const params = [first, `${p ? p.title.toLowerCase() : "a few things"}${more}`]
  return {
    to: co.customer.phone ?? "",
    template: WA_TEMPLATE.name,
    language: WA_TEMPLATE.language,
    category: WA_TEMPLATE.category,
    params,
    body: WA_TEMPLATE.body.replace("{{1}}", params[0]).replace("{{2}}", params[1]),
    button: WA_TEMPLATE.button,
  }
}
