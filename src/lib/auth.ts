import { isAdmin } from "./guard"
import { accessTokenFor, shopifyEnabled, ShopifyError, verifyIdToken } from "./shopify"

/**
 * Who is calling a real (non-sandbox) route:
 *  - inside the Shopify admin, App Bridge adds `Authorization: Bearer <ID token>` to the app's own requests; or
 *  - a script or scheduled job with TILLROLL_ADMIN_TOKEN, for one shop set by SHOPIFY_SHOP and SHOPIFY_ACCESS_TOKEN.
 * Anything else is the public demo, which only ever touches the sandbox.
 */
export type Caller = { kind: "shopify"; shop: string; accessToken: string } | { kind: "sandbox" }

export async function caller(req: Request): Promise<Caller> {
  const bearer = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")
  if (bearer.split(".").length === 3 && shopifyEnabled()) {
    const { shop } = verifyIdToken(bearer, { apiKey: process.env.SHOPIFY_API_KEY ?? "", secret: process.env.SHOPIFY_API_SECRET ?? "" })
    return { kind: "shopify", shop, accessToken: await accessTokenFor(shop, bearer) }
  }
  if (isAdmin(req)) {
    const shop = process.env.SHOPIFY_SHOP ?? ""
    const token = process.env.SHOPIFY_ACCESS_TOKEN ?? ""
    if (!shop || !token) throw new ShopifyError("The admin token works, but SHOPIFY_SHOP and SHOPIFY_ACCESS_TOKEN are not set.", 503)
    return { kind: "shopify", shop, accessToken: token }
  }
  return { kind: "sandbox" }
}

/** 401s tell App Bridge to fetch a fresh ID token and retry once. */
export function authError(e: unknown): Response {
  const status = e instanceof ShopifyError ? e.status : 500
  const headers: Record<string, string> = { "cache-control": "no-store" }
  if (status === 401) headers["x-shopify-retry-invalid-session-request"] = "1"
  return Response.json({ error: e instanceof Error ? e.message : "Something went wrong." }, { status, headers })
}
