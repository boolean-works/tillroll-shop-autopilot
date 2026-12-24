import { expect, test } from "@playwright/test"

test("status shows switches, never a secret", async ({ request }) => {
  const r = await request.get("/api/status")
  const j = await r.json()
  expect(Object.keys(j).sort()).toEqual(["adminToken", "claude", "email", "model", "sheets", "shopify", "shopifyApiVersion", "whatsapp"])
  for (const v of Object.values(j)) expect(["boolean", "string", "object"]).toContain(typeof v)
})

test("describe drafts from facts and says when the AI writer is off", async ({ request }) => {
  const r = await request.post("/api/describe", { data: { ids: ["gid://shopify/Product/sbx-101"], writer: "claude" } })
  expect(r.status()).toBe(200)
  const j = await r.json()
  expect(j.drafts).toHaveLength(1)
  if (j.writer === "template") expect(j.notice).toMatch(/AI writer is off/)
})

test("the real webhook endpoint refuses unsigned deliveries", async ({ request }) => {
  const r = await request.post("/api/webhooks", { data: '{"shop_domain":"x"}', headers: { "x-shopify-topic": "shop/redact", "x-shopify-hmac-sha256": "nope" } })
  expect([401, 503]).toContain(r.status())
})

test("the public demo never sends reminders", async ({ request }) => {
  const r = await request.post("/api/recovery/run", { data: {} })
  expect(r.status()).toBe(403)
})
