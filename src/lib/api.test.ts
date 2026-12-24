import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { afterEach, beforeEach, describe, it } from "node:test"
import { STALL_CSV } from "@/content/stock"
import { CHECKOUTS, DEMO_NOW, SENT_BEFORE } from "@/content/checkouts"
import { parseCsv, rewriteStockCsv } from "@/engine/csv"
import { diffWords, readable } from "@/engine/diff"
import { POST as describePost } from "@/app/api/describe/route"
import { POST as publishPost } from "@/app/api/describe/publish/route"
import { POST as recoveryPlan } from "@/app/api/recovery/plan/route"
import { POST as recoveryRun } from "@/app/api/recovery/run/route"
import { POST as syncApply } from "@/app/api/sync/apply/route"
import { POST as syncPlan } from "@/app/api/sync/plan/route"
import { POST as webhookDemo } from "@/app/api/webhooks/demo/route"
import { POST as webhookPost } from "@/app/api/webhooks/route"
import { resetLimits } from "./guard"
import { exchangeToken, mapCheckout, mapProduct, setAvailable, ShopifyError, verifyIdToken } from "./shopify"
import { switches } from "./switches"
import { memoryStore, processWebhook, signBody } from "./webhooks"
import { templateBody } from "./whatsapp"

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) })

const SECRET = "test-client-secret-0123456789"
const KEY = "test-api-key"
function idToken(claims: Record<string, unknown>, secret = SECRET, alg = "HS256") {
  const h = Buffer.from(JSON.stringify({ alg, typ: "JWT" })).toString("base64url")
  const b = Buffer.from(JSON.stringify(claims)).toString("base64url")
  const s = createHmac("sha256", secret).update(`${h}.${b}`).digest("base64url")
  return `${h}.${b}.${s}`
}
const NOW = 1_800_000_000_000
const good = { iss: "https://demo-shop.myshopify.com/admin", dest: "https://demo-shop.myshopify.com", aud: KEY, sub: "42", exp: NOW / 1000 + 60, nbf: NOW / 1000 - 5, iat: NOW / 1000 - 5, jti: "j", sid: "s" }

describe("Shopify ID tokens and token exchange (unverified against Shopify)", () => {
  it("accepts a good token and returns the shop", () => {
    assert.equal(verifyIdToken(idToken(good), { apiKey: KEY, secret: SECRET, now: NOW }).shop, "demo-shop.myshopify.com")
  })
  it("rejects expired, early, other-app, mismatched, unsigned and wrongly signed tokens", () => {
    const bad = [
      idToken({ ...good, exp: NOW / 1000 - 1 }),
      idToken({ ...good, nbf: NOW / 1000 + 30 }),
      idToken({ ...good, aud: "another-app" }),
      idToken({ ...good, iss: "https://evil.myshopify.com/admin" }),
      idToken({ ...good, dest: "https://evil.example.com" }),
      idToken(good, "wrong-secret"),
      idToken(good, SECRET, "none"),
      "not.a.jwt!",
    ]
    for (const t of bad) assert.throws(() => verifyIdToken(t, { apiKey: KEY, secret: SECRET, now: NOW }), (e: unknown) => e instanceof ShopifyError && e.status === 401)
    assert.throws(() => verifyIdToken(idToken(good), { apiKey: KEY, secret: "", now: NOW }), (e: unknown) => e instanceof ShopifyError && e.status === 500)
  })
  it("asks for an expiring offline token", async () => {
    process.env.SHOPIFY_API_KEY = KEY
    process.env.SHOPIFY_API_SECRET = SECRET
    let sent: Record<string, unknown> = {}
    let url = ""
    const f = (async (u: string, init: RequestInit) => {
      url = u
      sent = JSON.parse(String(init.body))
      return Response.json({ access_token: "shpat_x", scope: "read_products", expires_in: 3600, refresh_token: "r", refresh_token_expires_in: 7776000 })
    }) as unknown as typeof fetch
    const t = await exchangeToken("demo-shop.myshopify.com", "id.token.here", f, NOW)
    assert.equal(url, "https://demo-shop.myshopify.com/admin/oauth/access_token")
    assert.equal(sent.grant_type, "urn:ietf:params:oauth:grant-type:token-exchange")
    assert.equal(sent.requested_token_type, "urn:shopify:params:oauth:token-type:offline-access-token")
    assert.equal(sent.expiring, 1)
    assert.equal(t.expiresAt, NOW + 3_600_000)
    delete process.env.SHOPIFY_API_KEY
    delete process.env.SHOPIFY_API_SECRET
  })
})

describe("Shopify mapping and writes (fakes)", () => {
  it("maps a product's tillroll metafields to facts, and skips a product without care", () => {
    const raw = {
      id: "gid://shopify/Product/1", handle: "mug", title: "Mug", productType: "Mugs", tags: [], descriptionHtml: "<p>Old &amp; tired.</p>",
      variants: { nodes: [{ sku: "M-1", price: "18.00", inventoryItem: { id: "gid://shopify/InventoryItem/9" } }] },
      metafields: { nodes: [{ key: "material", value: "Stoneware" }, { key: "dimensions", value: "9 cm tall" }, { key: "care", value: "Dishwasher safe" }, { key: "claims", value: '[{"claim":"Thrown by hand","evidence":"Maker\'s note"}]' }] },
    }
    const p = mapProduct(raw)!
    assert.equal(p.priceP, 1800)
    assert.equal(p.description, "Old & tired.")
    assert.deepEqual(p.facts.claims, [{ claim: "Thrown by hand", evidence: "Maker's note" }])
    assert.equal(mapProduct({ ...raw, metafields: { nodes: raw.metafields.nodes.filter((n) => n.key !== "care") } }), null)
  })
  it("counts WhatsApp as opted in only when Shopify says SUBSCRIBED", () => {
    const base = {
      id: "gid://shopify/AbandonedCheckout/1", createdAt: "2027-03-13T08:00:00Z", completedAt: null, abandonedCheckoutUrl: "https://x.example/r",
      totalPriceSet: { shopMoney: { amount: "70.00" } }, lineItems: { nodes: [{ quantity: 1, variant: { product: { id: "gid://shopify/Product/1" } } }] },
    }
    const who = (state: string) => ({ firstName: "Ana", lastName: "B", defaultEmailAddress: { emailAddress: "ana@example.com", marketingState: "INVALID" as const }, defaultPhoneNumber: { phoneNumber: "+447700900111", whatsAppMarketingConsent: { state, updatedAt: "2027-01-01T00:00:00Z", collectedFrom: "OTHER" } } })
    assert.ok(mapCheckout({ ...base, customer: who("SUBSCRIBED") }).whatsapp)
    assert.equal(mapCheckout({ ...base, customer: who("PENDING") }).whatsapp, null)
    assert.equal(mapCheckout({ ...base, customer: who("SUBSCRIBED") }).emailConsent, "INVALID")
    assert.equal(mapCheckout({ ...base, customer: null }).emailConsent, "NOT_SUBSCRIBED")
  })
  it("writes available with changeFromQuantity and an idempotency key; a stale count is a 409", async () => {
    let vars: Record<string, unknown> = {}
    let query = ""
    const ok = (async (_u: string, init: RequestInit) => {
      const j = JSON.parse(String(init.body))
      vars = j.variables
      query = j.query
      return Response.json({ data: { inventorySetQuantities: { userErrors: [] } } })
    }) as unknown as typeof fetch
    await setAvailable("s.myshopify.com", "t", "gid://shopify/Location/1", [{ inventoryItemId: "gid://shopify/InventoryItem/9", quantity: 4, changeFromQuantity: 7 }], "k1", ok)
    assert.match(query, /@idempotent\(key: \$key\)/)
    assert.equal(vars.key, "k1")
    assert.deepEqual((vars.input as { quantities: unknown[] }).quantities[0], { inventoryItemId: "gid://shopify/InventoryItem/9", locationId: "gid://shopify/Location/1", quantity: 4, changeFromQuantity: 7 })
    assert.equal((vars.input as { name: string }).name, "available")
    const stale = (async () => Response.json({ data: { inventorySetQuantities: { userErrors: [{ message: "moved", code: "CHANGE_FROM_QUANTITY_STALE" }] } } })) as unknown as typeof fetch
    await assert.rejects(setAvailable("s.myshopify.com", "t", "L", [{ inventoryItemId: "I", quantity: 1, changeFromQuantity: 2 }], "k2", stale), (e: unknown) => e instanceof ShopifyError && e.status === 409)
  })
  it("builds a WhatsApp template send with body parameters", () => {
    const b = templateBody({ to: "+44 7700 900123", template: "basket_reminder", language: "en_GB", category: "MARKETING", params: ["Rohan", "herringbone wool throw"], body: "", button: "" })
    assert.equal(b.to, "447700900123")
    assert.deepEqual(b.template.components[0].parameters, [{ type: "text", text: "Rohan" }, { type: "text", text: "herringbone wool throw" }])
  })
})

describe("processWebhook", () => {
  const headers = (raw: string, secret: string, extra: Record<string, string> = {}) =>
    new Headers({ "x-shopify-hmac-sha256": signBody(raw, secret), "x-shopify-topic": "customers/redact", "x-shopify-shop-domain": "s.myshopify.com", ...extra })
  const raw = JSON.stringify({ shop_domain: "s.myshopify.com", customer: { email: "isla.brennan@example.com" } })
  const ctx = () => {
    const store = memoryStore()
    store.set("s.myshopify.com", { checkouts: CHECKOUTS, log: SENT_BEFORE })
    return { secrets: ["new-secret"], store, seen: new Set<string>() }
  }
  it("503 with no secret, 401 for a bad HMAC or a non-object body", () => {
    assert.equal(processWebhook(raw, headers(raw, "x"), { ...ctx(), secrets: [""] }).status, 503)
    assert.equal(processWebhook(raw, headers(raw, "wrong"), ctx()).status, 401)
    assert.equal(processWebhook("[1,2]", headers("[1,2]", "new-secret"), ctx()).status, 401)
  })
  it("accepts the previous secret during a rotation, redacts, and ignores a retry", () => {
    const c = { ...ctx(), secrets: ["new-secret", "old-secret"] }
    const h = headers(raw, "old-secret", { "x-shopify-webhook-id": "w-1" })
    const first = processWebhook(raw, h, c)
    assert.equal(first.status, 200)
    assert.equal(c.store.get("s.myshopify.com").checkouts.some((x) => x.id === "sbx-1005"), false)
    const again = processWebhook(raw, h, c)
    assert.equal(again.body.duplicate, true)
  })
  it("shop/redact forgets the shop; app/uninstalled drops the token", () => {
    const c = ctx()
    const r = JSON.stringify({ shop_domain: "s.myshopify.com" })
    processWebhook(r, headers(r, "new-secret", { "x-shopify-topic": "shop/redact" }), c)
    assert.deepEqual(c.store.get("s.myshopify.com"), { checkouts: [], log: [] })
    let dropped = ""
    processWebhook(r, headers(r, "new-secret", { "x-shopify-topic": "app/uninstalled" }), { ...c, onUninstall: (s) => (dropped = s) })
    assert.equal(dropped, "s.myshopify.com")
  })
})

describe("CSV write-back and the readable diff", () => {
  it("changes only the quantity column and escapes formula cells", () => {
    const out = rewriteStockCsv(`SKU,Item,Quantity\nA-1,=HYPERLINK("x"),3\nB-2,Plain,5\n`, { "A-1": 9 })
    const t = parseCsv(out)
    assert.deepEqual(t[1], ["A-1", `'=HYPERLINK("x")`, "9"])
    assert.deepEqual(t[2], ["B-2", "Plain", "5"])
    assert.ok(rewriteStockCsv(STALL_CSV, {}).includes("West Pier print, A3"))
  })
  it("folds short unchanged islands into the change around them", () => {
    const ops = readable(diffWords("Our best-selling bowl is eco", "A stoneware bowl made in Stoke"))
    assert.ok(ops.length < diffWords("Our best-selling bowl is eco", "A stoneware bowl made in Stoke").length)
    assert.equal(ops.filter((o) => o.type !== "add").map((o) => o.text).join(""), "Our best-selling bowl is eco")
    assert.equal(ops.filter((o) => o.type !== "del").map((o) => o.text).join(""), "A stoneware bowl made in Stoke")
  })
})

describe("API routes (sandbox)", () => {
  beforeEach(() => resetLimits())
  afterEach(() => {
    delete process.env.SHOPIFY_API_SECRET
  })
  it("describe: template drafts, a notice when the AI is off, and input limits", async () => {
    const r = await describePost(post({ ids: ["gid://shopify/Product/sbx-102"], writer: "claude" }))
    const j = await r.json()
    assert.equal(r.status, 200)
    assert.equal(j.writer, "template")
    assert.match(j.notice, /AI writer is off/)
    assert.deepEqual(j.drafts[0].flags, [])
    assert.equal((await describePost(post({ ids: Array(7).fill("x") }))).status, 400)
    assert.equal((await describePost(post("not json"))).status, 400)
    assert.equal((await describePost(post({ ids: ["nope"] }))).status, 404)
  })
  it("describe: rate limited per address", async () => {
    let last = 200
    for (let i = 0; i < 21; i++) last = (await describePost(post({ ids: Array(6).fill("gid://shopify/Product/sbx-101") }))).status
    assert.equal(last, 429)
  })
  it("publish: refuses unbacked claims, needs a name, and returns checked HTML in the sandbox", async () => {
    const id = "gid://shopify/Product/sbx-102"
    const bad = await publishPost(post({ productId: id, paragraphs: ["An eco-friendly bowl <script>."], bullets: [], approvedBy: "Sam" }))
    assert.equal(bad.status, 422)
    assert.equal((await publishPost(post({ productId: id, paragraphs: ["A bowl."], bullets: [], approvedBy: "" }))).status, 400)
    const ok = await publishPost(post({ productId: id, paragraphs: ["A stoneware bowl <b>for</b> sharing."], bullets: ["Size: 28 cm"], approvedBy: "Sam" }))
    const j = await ok.json()
    assert.equal(ok.status, 200)
    assert.equal(j.sandbox, true)
    assert.equal(j.published, false)
    assert.match(j.descriptionHtml, /&lt;b&gt;for&lt;\/b&gt;/)
  })
  it("sync: plans the sample and applies only decided reviews", async () => {
    const p = await (await syncPlan(post({}))).json()
    assert.equal(p.counts.review, 3)
    assert.equal(p.counts.unmatched, 2)
    const a = await (await syncApply(post({ decisions: { "PP-LGT-RAT": 0 } }))).json()
    assert.equal(a.shopify["PP-LGT-RAT"], 0)
    assert.deepEqual(a.held.sort(), ["PP-BRD-OAK", "PP-GLS-TUM"])
    assert.match(a.csv, /PP-MUG-SPK,Speckled mug,11/)
    assert.equal((await syncPlan(post({ shopify: { X: -1 } }))).status, 400)
  })
  it("recovery: plans within the demo week; the public demo can't send", async () => {
    const j = await (await recoveryPlan(post({ now: DEMO_NOW }))).json()
    assert.equal(j.rows.length, 8)
    assert.equal((await recoveryPlan(post({ now: DEMO_NOW + 8 * 24 * 3600_000 }))).status, 400)
    assert.equal((await recoveryRun(post({}))).status, 403)
  })
  it("webhooks: 503 without a secret, 200 signed, 401 tampered; the demo tester shows the same", async () => {
    const raw = JSON.stringify({ shop_domain: "s.myshopify.com" })
    assert.equal((await webhookPost(post(raw, { "x-shopify-topic": "shop/redact", "x-shopify-hmac-sha256": "x" }))).status, 503)
    process.env.SHOPIFY_API_SECRET = "real-secret-for-test"
    const signed = await webhookPost(post(raw, { "x-shopify-topic": "shop/redact", "x-shopify-hmac-sha256": signBody(raw, "real-secret-for-test") }))
    assert.equal(signed.status, 200)
    assert.equal((await webhookPost(post(raw + " ", { "x-shopify-topic": "shop/redact", "x-shopify-hmac-sha256": signBody(raw, "real-secret-for-test") }))).status, 401)
    const payload = JSON.stringify({ shop_domain: "x", customer: { email: "rohan.mistry@example.com" } })
    const d1 = await (await webhookDemo(post({ topic: "customers/data_request", payload }))).json()
    assert.equal(d1.outcome.status, 200)
    assert.deepEqual(d1.outcome.body.result.report.checkouts, ["sbx-1002"])
    const d2 = await (await webhookDemo(post({ topic: "customers/data_request", payload, tamper: true }))).json()
    assert.equal(d2.outcome.status, 401)
    const d3 = await (await webhookDemo(post({ topic: "customers/redact", payload, replay: true }))).json()
    assert.equal(d3.replay.body.duplicate, true)
    assert.equal(JSON.stringify(d1).includes("real-secret-for-test"), false)
  })
  it("status reports switches only, never a secret", () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-secret"
    const s = switches()
    assert.equal(s.claude, true)
    assert.equal(JSON.stringify(s).includes("sk-ant"), false)
    delete process.env.ANTHROPIC_API_KEY
  })
})
