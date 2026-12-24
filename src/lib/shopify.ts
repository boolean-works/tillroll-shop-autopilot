import { createHmac, timingSafeEqual } from "node:crypto"
import type { Checkout, Facts, MarketingState, Product } from "@/engine/types"

/**
 * The real Shopify path (unverified: needs a Shopify Partner account, an app and a development store). Off unless
 * SHOPIFY_API_KEY and SHOPIFY_API_SECRET are set. Written against Admin GraphQL 2026-10 and Shopify's docs as read on
 * 24 Dec 2026; see /how-it-works#sources.
 *
 * Embedded requests carry an App Bridge ID token (a one-minute HS256 JWT signed with the client secret). The server
 * checks it, then swaps it for an expiring offline access token (required for apps created from 1 Dec 2026).
 */
export const API_VERSION = () => process.env.SHOPIFY_API_VERSION || "2026-10"
export const shopifyEnabled = () => Boolean(process.env.SHOPIFY_API_KEY && process.env.SHOPIFY_API_SECRET)
export const SCOPES = ["read_products", "write_products", "read_inventory", "write_inventory", "read_locations", "read_orders", "read_customers"] as const

type Fetch = typeof fetch
export class ShopifyError extends Error {
  constructor(
    message: string,
    readonly status = 500,
  ) {
    super(message)
  }
}

const SHOP_RE = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/

export interface IdTokenClaims {
  iss: string
  dest: string
  aud: string
  sub?: string
  exp: number
  nbf: number
  iat?: number
  jti?: string
  sid?: string
}

/** Verifies an App Bridge ID token and returns the shop's myshopify domain. Throws ShopifyError(401) on any failure. */
export function verifyIdToken(token: string, opts: { apiKey: string; secret: string; now?: number }): { shop: string; claims: IdTokenClaims } {
  if (!opts.secret) throw new ShopifyError("The app's client secret is not set.", 500)
  const parts = token.split(".")
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) throw new ShopifyError("Not a compact JWT.", 401)
  const [h, b, s] = parts
  let header: { alg?: string; typ?: string }
  let claims: IdTokenClaims
  try {
    header = JSON.parse(Buffer.from(h, "base64url").toString("utf8"))
    claims = JSON.parse(Buffer.from(b, "base64url").toString("utf8"))
  } catch {
    throw new ShopifyError("Unreadable token.", 401)
  }
  if (header.alg !== "HS256") throw new ShopifyError("Unexpected signing algorithm.", 401)
  const want = createHmac("sha256", opts.secret).update(`${h}.${b}`).digest()
  const got = Buffer.from(s, "base64url")
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new ShopifyError("Bad signature.", 401)
  const now = Math.floor((opts.now ?? Date.now()) / 1000)
  if (typeof claims.exp !== "number" || claims.exp <= now) throw new ShopifyError("Token expired.", 401)
  if (typeof claims.nbf !== "number" || claims.nbf > now) throw new ShopifyError("Token not valid yet.", 401)
  if (claims.aud !== opts.apiKey) throw new ShopifyError("Token is for another app.", 401)
  let shop: string
  try {
    shop = new URL(claims.dest).hostname
  } catch {
    throw new ShopifyError("Bad destination.", 401)
  }
  if (!SHOP_RE.test(shop) || claims.dest !== `https://${shop}` || claims.iss !== `https://${shop}/admin`) throw new ShopifyError("Issuer and destination don't match.", 401)
  return { shop, claims }
}

export interface AccessToken {
  accessToken: string
  scope: string
  expiresAt: number
  refreshToken?: string
  refreshExpiresAt?: number
}

const parseToken = (j: { access_token: string; scope?: string; expires_in?: number; refresh_token?: string; refresh_token_expires_in?: number }, now: number): AccessToken => ({
  accessToken: j.access_token,
  scope: j.scope ?? "",
  expiresAt: now + (j.expires_in ?? 3600) * 1000,
  refreshToken: j.refresh_token,
  refreshExpiresAt: j.refresh_token_expires_in ? now + j.refresh_token_expires_in * 1000 : undefined,
})

/** Token exchange: ID token in, expiring offline access token (one hour, with a 90-day refresh token) out. */
export async function exchangeToken(shop: string, idToken: string, f: Fetch = fetch, now = Date.now()): Promise<AccessToken> {
  const res = await f(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      client_id: process.env.SHOPIFY_API_KEY,
      client_secret: process.env.SHOPIFY_API_SECRET,
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      subject_token: idToken,
      subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
      requested_token_type: "urn:shopify:params:oauth:token-type:offline-access-token",
      expiring: 1,
    }),
  })
  if (!res.ok) throw new ShopifyError(`Token exchange failed (${res.status}).`, res.status === 400 ? 401 : 502)
  return parseToken(await res.json(), now)
}

/** Refresh tokens rotate on every use, so the new one replaces the old. */
export async function refreshToken(shop: string, refresh: string, f: Fetch = fetch, now = Date.now()): Promise<AccessToken> {
  const res = await f(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ client_id: process.env.SHOPIFY_API_KEY, client_secret: process.env.SHOPIFY_API_SECRET, grant_type: "refresh_token", refresh_token: refresh }),
  })
  if (!res.ok) throw new ShopifyError(`Token refresh failed (${res.status}).`, 502)
  return parseToken(await res.json(), now)
}

/** Per instance, in memory. A real install keeps these in a database, encrypted. */
const tokens = new Map<string, AccessToken>()
export const forgetShop = (shop: string) => tokens.delete(shop)

export async function accessTokenFor(shop: string, idToken: string, f: Fetch = fetch): Promise<string> {
  const now = Date.now()
  const t = tokens.get(shop)
  if (t && t.expiresAt - 60_000 > now) return t.accessToken
  const next = t?.refreshToken && (t.refreshExpiresAt ?? 0) > now ? await refreshToken(shop, t.refreshToken, f) : await exchangeToken(shop, idToken, f)
  tokens.set(shop, next)
  return next.accessToken
}

export async function graphql<T>(shop: string, accessToken: string, query: string, variables: Record<string, unknown>, f: Fetch = fetch): Promise<T> {
  const res = await f(`https://${shop}/admin/api/${API_VERSION()}/graphql.json`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-shopify-access-token": accessToken },
    body: JSON.stringify({ query, variables }),
  })
  if (!res.ok) throw new ShopifyError(`Shopify returned ${res.status}.`, 502)
  const j = (await res.json()) as { data?: T; errors?: { message: string }[] }
  if (j.errors?.length) throw new ShopifyError(`Shopify: ${j.errors.map((e) => e.message).join("; ")}`, 502)
  if (!j.data) throw new ShopifyError("Shopify returned no data.", 502)
  return j.data
}

/* ---------------- Operations (Admin GraphQL 2026-10) ---------------- */

/** Product facts live in metafields (namespace "tillroll"). A draft may claim only what is in them. */
export const PRODUCTS_QUERY = /* GraphQL */ `
  query TillrollProducts($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id handle title productType tags descriptionHtml
        variants(first: 1) { nodes { sku price inventoryItem { id } } }
        metafields(namespace: "tillroll", first: 20) { nodes { key value } }
      }
    }
  }`

export const PRODUCT_UPDATE = /* GraphQL */ `
  mutation TillrollPublish($product: ProductUpdateInput!) {
    productUpdate(product: $product) { product { id } userErrors { field message } }
  }`

export const LEVELS_QUERY = /* GraphQL */ `
  query TillrollLevels($location: ID!, $first: Int!, $after: String) {
    location(id: $location) {
      inventoryLevels(first: $first, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes { item { id sku } quantities(names: ["available"]) { name quantity } }
      }
    }
  }`

/** Writes "available" only, always with changeFromQuantity (stale reads fail instead of overwriting) and an idempotency key. */
export const INVENTORY_SET = /* GraphQL */ `
  mutation TillrollSet($input: InventorySetQuantitiesInput!, $key: String!) {
    inventorySetQuantities(input: $input) @idempotent(key: $key) {
      inventoryAdjustmentGroup { id }
      userErrors { field message code }
    }
  }`

/**
 * Abandoned checkouts with the consent fields that gate each channel. abandonedCheckoutUrl needs approval for all four
 * protected customer fields (name, email, phone, address); without it Shopify returns no list at all.
 */
export const CHECKOUTS_QUERY = /* GraphQL */ `
  query TillrollCheckouts($first: Int!, $query: String) {
    abandonedCheckouts(first: $first, query: $query) {
      nodes {
        id createdAt completedAt abandonedCheckoutUrl
        totalPriceSet { shopMoney { amount currencyCode } }
        lineItems(first: 20) { nodes { quantity variant { product { id } } } }
        customer {
          firstName lastName
          defaultEmailAddress { emailAddress marketingState }
          defaultPhoneNumber { phoneNumber whatsAppMarketingConsent { state updatedAt collectedFrom } }
        }
      }
    }
  }`

/* ---------------- Mapping ---------------- */

interface RawProduct {
  id: string
  handle: string
  title: string
  productType: string
  tags: string[]
  descriptionHtml: string
  variants: { nodes: { sku: string | null; price: string; inventoryItem: { id: string } }[] }
  metafields: { nodes: { key: string; value: string }[] }
}

const strip = (html: string) =>
  html
    .replace(/<\/(p|li|h\d)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim()

function jsonList<T>(v: string | undefined): T[] {
  if (!v) return []
  try {
    const j = JSON.parse(v)
    return Array.isArray(j) ? j : []
  } catch {
    return []
  }
}

/** Shopify product + "tillroll" metafields → the engine's Product. Products without material, size and care facts get no draft. */
export function mapProduct(p: RawProduct): (Product & { inventoryItemId: string }) | null {
  const m = Object.fromEntries(p.metafields.nodes.map((n) => [n.key, n.value]))
  const v = p.variants.nodes[0]
  if (!v || !m.material || !m.dimensions || !m.care) return null
  const facts: Facts = {
    material: m.material,
    dimensions: m.dimensions,
    colour: m.colour || undefined,
    care: m.care,
    madeIn: m.made_in || undefined,
    madeBy: m.made_by || undefined,
    claims: jsonList<{ claim: string; evidence: string }>(m.claims).filter((c) => c && typeof c.claim === "string" && typeof c.evidence === "string"),
    details: jsonList<string>(m.details).filter((d) => typeof d === "string"),
  }
  return {
    id: p.id,
    handle: p.handle,
    title: p.title,
    productType: p.productType,
    tags: p.tags,
    priceP: Math.round(Number(v.price) * 100),
    sku: v.sku ?? "",
    description: strip(p.descriptionHtml),
    facts,
    sold28: Number(m.sold_28_days) || 0,
    inventoryItemId: v.inventoryItem.id,
  }
}

interface RawCheckout {
  id: string
  createdAt: string
  completedAt: string | null
  abandonedCheckoutUrl: string
  totalPriceSet: { shopMoney: { amount: string } }
  lineItems: { nodes: { quantity: number; variant: { product: { id: string } } | null }[] }
  customer: {
    firstName: string | null
    lastName: string | null
    defaultEmailAddress: { emailAddress: string; marketingState: MarketingState } | null
    defaultPhoneNumber: { phoneNumber: string; whatsAppMarketingConsent: { state: string; updatedAt: string | null; collectedFrom: string | null } | null } | null
  } | null
}

/** Shopify abandoned checkout → the engine's Checkout. WhatsApp counts as opted in only when Shopify says SUBSCRIBED. */
export function mapCheckout(c: RawCheckout): Checkout {
  const wa = c.customer?.defaultPhoneNumber?.whatsAppMarketingConsent
  return {
    id: c.id,
    createdAt: c.createdAt,
    completedAt: c.completedAt,
    customer: {
      name: [c.customer?.firstName, c.customer?.lastName].filter(Boolean).join(" ") || "Customer",
      email: c.customer?.defaultEmailAddress?.emailAddress ?? "",
      phone: c.customer?.defaultPhoneNumber?.phoneNumber ?? null,
    },
    emailConsent: c.customer?.defaultEmailAddress?.marketingState ?? "NOT_SUBSCRIBED",
    whatsapp: wa?.state === "SUBSCRIBED" ? { optedInAt: wa.updatedAt ?? c.createdAt, source: wa.collectedFrom ?? "Shopify" } : null,
    lines: c.lineItems.nodes.filter((l) => l.variant).map((l) => ({ productId: l.variant!.product.id, qty: l.quantity })),
    totalP: Math.round(Number(c.totalPriceSet.shopMoney.amount) * 100),
    recoveryUrl: c.abandonedCheckoutUrl,
  }
}

export async function fetchProducts(shop: string, token: string, f: Fetch = fetch, max = 250) {
  const out: (Product & { inventoryItemId: string })[] = []
  let after: string | null = null
  let skipped = 0
  do {
    const d: { products: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: RawProduct[] } } = await graphql(shop, token, PRODUCTS_QUERY, { first: 50, after }, f)
    for (const n of d.products.nodes) {
      const p = mapProduct(n)
      if (p) out.push(p)
      else skipped++
    }
    after = d.products.pageInfo.hasNextPage ? d.products.pageInfo.endCursor : null
  } while (after && out.length + skipped < max)
  return { products: out, skipped }
}

export async function publishDescription(shop: string, token: string, productId: string, descriptionHtml: string, f: Fetch = fetch) {
  const d: { productUpdate: { userErrors: { field: string[]; message: string }[] } } = await graphql(shop, token, PRODUCT_UPDATE, { product: { id: productId, descriptionHtml } }, f)
  if (d.productUpdate.userErrors.length) throw new ShopifyError(d.productUpdate.userErrors.map((e) => e.message).join("; "), 422)
}

export async function fetchLevels(shop: string, token: string, location: string, f: Fetch = fetch): Promise<Record<string, { qty: number; itemId: string }>> {
  const out: Record<string, { qty: number; itemId: string }> = {}
  let after: string | null = null
  do {
    const d: { location: { inventoryLevels: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: { item: { id: string; sku: string | null }; quantities: { name: string; quantity: number }[] }[] } } | null } =
      await graphql(shop, token, LEVELS_QUERY, { location, first: 100, after }, f)
    if (!d.location) throw new ShopifyError("Location not found.", 404)
    for (const n of d.location.inventoryLevels.nodes) if (n.item.sku) out[n.item.sku] = { qty: n.quantities.find((q) => q.name === "available")?.quantity ?? 0, itemId: n.item.id }
    after = d.location.inventoryLevels.pageInfo.hasNextPage ? d.location.inventoryLevels.pageInfo.endCursor : null
  } while (after)
  return out
}

export interface SetQuantity {
  inventoryItemId: string
  quantity: number
  /** What the app read before planning. If Shopify's count moved since, the write fails (CHANGE_FROM_QUANTITY_STALE). */
  changeFromQuantity: number
}

export async function setAvailable(shop: string, token: string, location: string, changes: SetQuantity[], key: string, f: Fetch = fetch) {
  const input = {
    name: "available",
    reason: "correction",
    referenceDocumentUri: `tillroll://sync/${key}`,
    quantities: changes.map((c) => ({ inventoryItemId: c.inventoryItemId, locationId: location, quantity: c.quantity, changeFromQuantity: c.changeFromQuantity })),
  }
  const d: { inventorySetQuantities: { userErrors: { message: string; code: string | null }[] } } = await graphql(shop, token, INVENTORY_SET, { input, key }, f)
  const errs = d.inventorySetQuantities.userErrors
  if (errs.length) throw new ShopifyError(errs.map((e) => `${e.code ?? "ERROR"}: ${e.message}`).join("; "), errs.some((e) => e.code === "CHANGE_FROM_QUANTITY_STALE") ? 409 : 422)
}

export async function fetchCheckouts(shop: string, token: string, sinceIso: string, f: Fetch = fetch): Promise<Checkout[]> {
  const d: { abandonedCheckouts: { nodes: RawCheckout[] } } = await graphql(shop, token, CHECKOUTS_QUERY, { first: 100, query: `created_at:>='${sinceIso}'` }, f)
  return d.abandonedCheckouts.nodes.map(mapCheckout)
}
