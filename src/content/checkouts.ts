import { CATALOGUE } from "./catalogue"
import { SHOP } from "./shop"
import type { Checkout } from "@/engine/types"
import type { SentLog } from "@/engine/recovery"

/**
 * Sandbox abandoned checkouts on Saturday 13 March 2027 (UK time is GMT until 28 March). Customers are fictional,
 * with example.com addresses and Ofcom's drama numbers (07700 900xxx). Each one shows a consent or timing rule.
 */
export const DEMO_NOW = Date.parse("2027-03-13T10:00:00.000Z")

const total = (lines: { productId: string; qty: number }[]) => lines.reduce((n, l) => n + (CATALOGUE.find((p) => p.id === l.productId)?.priceP ?? 0) * l.qty, 0)
const id = (n: number) => `gid://shopify/Product/sbx-${100 + n}`
const co = (n: number, x: Omit<Checkout, "id" | "totalP" | "recoveryUrl">): Checkout => ({
  id: `sbx-${1000 + n}`,
  totalP: total(x.lines),
  recoveryUrl: `https://${SHOP.domain}/checkouts/sbx-${1000 + n}/recover`,
  ...x,
})

export const CHECKOUTS: Checkout[] = [
  co(1, {
    createdAt: "2027-03-13T08:40:00.000Z", customer: { name: "Amelia Hart", email: "amelia.hart@example.com", phone: null },
    emailConsent: "SUBSCRIBED", whatsapp: null, lines: [{ productId: id(2), qty: 1 }, { productId: id(3), qty: 2 }], completedAt: null,
  }),
  co(2, {
    createdAt: "2027-03-13T07:30:00.000Z", customer: { name: "Rohan Mistry", email: "rohan.mistry@example.com", phone: "+447700900123" },
    emailConsent: "NOT_SUBSCRIBED", whatsapp: { optedInAt: "2027-02-20T14:12:00.000Z", source: "WhatsApp sign-up form on the website, confirmed by replying YES" },
    lines: [{ productId: id(9), qty: 1 }], completedAt: null,
  }),
  co(3, {
    createdAt: "2027-03-12T16:00:00.000Z", customer: { name: "Grace Okoro", email: "grace.okoro@example.com", phone: "+447700900456" },
    emailConsent: "UNSUBSCRIBED", whatsapp: null, lines: [{ productId: id(12), qty: 1 }], completedAt: null,
  }),
  co(4, {
    createdAt: "2027-03-13T02:15:00.000Z", customer: { name: "Tom Ellery", email: "tom.ellery@example.com", phone: null },
    emailConsent: "SUBSCRIBED", whatsapp: null, lines: [{ productId: id(18), qty: 1 }, { productId: id(6), qty: 1 }], completedAt: null,
  }),
  co(5, {
    createdAt: "2027-03-12T11:00:00.000Z", customer: { name: "Isla Brennan", email: "isla.brennan@example.com", phone: "+447700900789" },
    emailConsent: "SUBSCRIBED", whatsapp: { optedInAt: "2027-01-08T10:30:00.000Z", source: "Asked in the shop and confirmed by replying YES" },
    lines: [{ productId: id(5), qty: 1 }], completedAt: null,
  }),
  co(6, {
    createdAt: "2027-03-13T09:00:00.000Z", customer: { name: "Noah Fenwick", email: "noah.fenwick@example.com", phone: null },
    emailConsent: "SUBSCRIBED", whatsapp: null, lines: [{ productId: id(7), qty: 2 }], completedAt: "2027-03-13T09:20:00.000Z",
  }),
  co(7, {
    createdAt: "2027-03-13T06:00:00.000Z", customer: { name: "Priya Sandhu", email: "priya.sandhu@example.com", phone: "+447700900321" },
    emailConsent: "PENDING", whatsapp: { optedInAt: "2027-03-01T18:45:00.000Z", source: "WhatsApp sign-up form on the website, confirmed by replying YES" },
    lines: [{ productId: id(22), qty: 1 }, { productId: id(16), qty: 3 }], completedAt: null,
  }),
  co(8, {
    createdAt: "2027-03-10T09:00:00.000Z", customer: { name: "Leo Marsh", email: "leo.marsh@example.com", phone: null },
    emailConsent: "SUBSCRIBED", whatsapp: null, lines: [{ productId: id(24), qty: 4 }], completedAt: null,
  }),
]

/** Messages already marked as sent before the demo starts (sandbox history). */
export const SENT_BEFORE: SentLog[] = [
  { checkoutId: "sbx-1005", step: "email-1", channel: "email", at: "2027-03-12T12:00:00.000Z", sandbox: true },
  { checkoutId: "sbx-1008", step: "email-1", channel: "email", at: "2027-03-10T10:00:00.000Z", sandbox: true },
  { checkoutId: "sbx-1008", step: "email-2", channel: "email", at: "2027-03-11T10:00:00.000Z", sandbox: true },
]
