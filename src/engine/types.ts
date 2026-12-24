/** A product in the catalogue. `facts` are the only things a description may claim. */
export interface Product {
  id: string
  handle: string
  title: string
  productType: string
  tags: string[]
  priceP: number
  sku: string
  /** The description on the shop today, as plain paragraphs (blank lines between). */
  description: string
  facts: Facts
  /** Units sold in the last 28 days, for days-of-cover. */
  sold28: number
  /** Per-product low-stock threshold; falls back to the shop default. */
  lowStockAt?: number
}

export interface Facts {
  material: string
  dimensions: string
  colour?: string
  care: string
  madeIn?: string
  madeBy?: string
  /** Claims the shop can back up, each with what backs it (shown beside the claim). */
  claims?: { claim: string; evidence: string }[]
  details?: string[]
}

/** A proposed description, structured so the app renders the HTML itself. */
export interface Proposal {
  productId: string
  paragraphs: string[]
  bullets: string[]
  seoTitle: string
  seoDescription: string
  source: "template" | "claude"
  model?: string
  note: string | null
}

export interface ClaimFlag {
  kind: "unsupported-claim" | "banned-word" | "price" | "length" | "spelling" | "exclamation" | "superlative" | "missing-care" | "missing-size"
  text: string
}

export interface StockRow {
  sku: string
  qty: number
}

export type SyncAction =
  | { kind: "in-sync"; sku: string; qty: number }
  | { kind: "push-to-channel"; sku: string; from: number; to: number; why: string }
  | { kind: "push-to-shopify"; sku: string; from: number; to: number; why: string }
  | { kind: "merge"; sku: string; shopify: number; channel: number; to: number; why: string }
  | { kind: "review"; sku: string; shopify: number; channel: number; base: number; suggested: number | null; why: string }
  | { kind: "unmatched"; sku: string; side: "shopify" | "channel"; why: string }

/** Shopify's CustomerEmailAddress.marketingState (Admin API 2026-10). */
export type MarketingState = "SUBSCRIBED" | "NOT_SUBSCRIBED" | "UNSUBSCRIBED" | "PENDING" | "INVALID"

export interface Checkout {
  id: string
  createdAt: string
  customer: { name: string; email: string; phone: string | null }
  emailConsent: MarketingState
  /** From Shopify's CustomerPhoneNumber.whatsAppMarketingConsent: set only when its state is SUBSCRIBED. */
  whatsapp: { optedInAt: string; source: string } | null
  lines: { productId: string; qty: number }[]
  totalP: number
  recoveryUrl: string
  completedAt: string | null
}

export type Channel = "email" | "whatsapp"

export interface PlannedMessage {
  checkoutId: string
  step: string
  channel: Channel
  dueAt: string
  status: "scheduled" | "due" | "blocked" | "sent" | "skipped"
  why: string
}
