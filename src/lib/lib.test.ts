import assert from "node:assert/strict"
import { createVerify, generateKeyPairSync } from "node:crypto"
import { beforeEach, describe, it } from "node:test"
import { productBySku } from "@/content/catalogue"
import { CHECKOUTS, SENT_BEFORE } from "@/content/checkouts"
import { claudeProposal, ClaudeError, TOOL, type MessagesClient } from "./claude"
import { sendEmail } from "./email"
import { assertion } from "./sheets"
import { handleCompliance, signBody, verifyHmac } from "./webhooks"

function fake(replies: { content: unknown[]; stop_reason: string | null }[]) {
  const calls: Record<string, unknown>[] = []
  const client: MessagesClient = {
    beta: {
      messages: {
        async create(params) {
          calls.push(params)
          const r = replies.shift()!
          return { model: "claude-opus-5-5", content: r.content as never, stop_reason: r.stop_reason }
        },
      },
    },
  }
  return { client, calls }
}

const draft = (paragraphs: string[]) => ({
  type: "tool_use",
  name: "write_description",
  input: { paragraphs, bullets: ["Size: 9 cm tall, holds 350 ml", "Care: Dishwasher and microwave safe"], seo_title: "Speckled stoneware mug", seo_description: "A speckled mug.", facts_used: ["Stoneware"], note_for_reviewer: null },
})

const GOOD =
  "A speckled stoneware mug for the first coffee of the day. It's made in Stoke-on-Trent from stoneware with a speckled oatmeal glaze, with a wide handle that fits two fingers and an unglazed foot ring. It stands 9 cm tall and holds 350 ml, so there's room for a proper cup of tea. It's dishwasher and microwave safe, which means it can be used every day rather than saved for best."

describe("Claude writer (fake client)", () => {
  const mug = productBySku("PP-MUG-SPK")!
  it("uses a strict tool, no forced tool_choice, low effort and the server-side fallback", async () => {
    const { client, calls } = fake([{ content: [draft([GOOD])], stop_reason: "tool_use" }])
    const r = await claudeProposal(mug, { client })
    assert.equal(TOOL.strict, true)
    assert.equal(calls[0].tool_choice, undefined)
    assert.deepEqual(calls[0].output_config, { effort: "low" })
    assert.deepEqual(calls[0].betas, ["server-side-fallback-2026-07-01"])
    assert.equal(r.proposal.source, "claude")
    assert.deepEqual(r.flags, [])
  })
  it("flags a claim the facts don't back, a banned word and an exclamation mark", async () => {
    const { client } = fake([{ content: [draft([`${GOOD} Eco-friendly and stunning!`])], stop_reason: "tool_use" }])
    const kinds = (await claudeProposal(mug, { client })).flags.map((f) => f.kind)
    assert.ok(kinds.includes("unsupported-claim"))
    assert.ok(kinds.includes("banned-word"))
    assert.ok(kinds.includes("exclamation"))
  })
  it("re-prompts once without a tool call, then gives up; stops on a refusal", async () => {
    const once = fake([{ content: [{ type: "text", text: "Here you go" }], stop_reason: "end_turn" }, { content: [draft([GOOD])], stop_reason: "tool_use" }])
    await claudeProposal(mug, { client: once.client })
    assert.equal(once.calls.length, 2)
    const never = fake([{ content: [], stop_reason: "end_turn" }, { content: [], stop_reason: "end_turn" }])
    await assert.rejects(claudeProposal(mug, { client: never.client }), ClaudeError)
    const refused = fake([{ content: [], stop_reason: "refusal" }])
    await assert.rejects(claudeProposal(mug, { client: refused.client }), /declined/)
  })
})

describe("webhooks", () => {
  const raw = JSON.stringify({ shop_domain: "sandbox.myshopify.com", customer: { email: "rohan.mistry@example.com" } })
  it("accepts a correct HMAC and rejects a tampered body, a wrong secret or no header", () => {
    const h = signBody(raw, "s3cret")
    assert.equal(verifyHmac(raw, h, "s3cret"), true)
    assert.equal(verifyHmac(raw.replace("rohan", "rohan2"), h, "s3cret"), false)
    assert.equal(verifyHmac(raw, h, "other"), false)
    assert.equal(verifyHmac(raw, null, "s3cret"), false)
    assert.equal(verifyHmac(raw, "not base64 at all", "s3cret"), false)
  })
  it("answers a data request, redacts a customer, and wipes a shop", () => {
    const held = { checkouts: CHECKOUTS, log: SENT_BEFORE }
    const req = handleCompliance("customers/data_request", JSON.parse(raw), held)
    assert.deepEqual(req.report?.checkouts, ["sbx-1002"])
    assert.equal(req.report?.whatsappConsent.length, 1)
    const red = handleCompliance("customers/redact", { customer: { email: "isla.brennan@example.com" } }, held)
    assert.deepEqual(red.deleted, { checkouts: ["sbx-1005"], messages: 1 })
    assert.equal(red.remaining?.checkouts.some((c) => c.id === "sbx-1005"), false)
    const shop = handleCompliance("shop/redact", { shop_domain: "sandbox.myshopify.com" }, held)
    assert.deepEqual(shop.remaining, { checkouts: [], log: [] })
  })
})

describe("adapters (fakes; unverified against real services)", () => {
  beforeEach(() => {
    process.env.RESEND_API_KEY = "re_test"
    process.env.TILLROLL_EMAIL_FROM = "shop@example.com"
  })
  it("signs a Google service-account assertion with RS256", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } })
    const jwt = assertion({ client_email: "sync@example.iam.gserviceaccount.com", private_key: privateKey }, 1_800_000_000)
    const [h, b, s] = jwt.split(".")
    assert.equal(JSON.parse(Buffer.from(b, "base64url").toString()).aud, "https://oauth2.googleapis.com/token")
    assert.equal(createVerify("RSA-SHA256").update(`${h}.${b}`).verify(publicKey, Buffer.from(s, "base64url")), true)
  })
  it("sends email through Resend with an idempotency key", async () => {
    const seen: { url: string; init: RequestInit }[] = []
    const f = (async (url: string, init: RequestInit) => {
      seen.push({ url, init })
      return new Response(JSON.stringify({ id: "em_1" }), { status: 200 })
    }) as unknown as typeof fetch
    const r = await sendEmail({ to: "amelia.hart@example.com", subject: "Hi", text: "Body" }, "sbx-1001:email-1", f)
    assert.equal(r.id, "em_1")
    assert.equal((seen[0].init.headers as Record<string, string>)["idempotency-key"], "sbx-1001:email-1")
    assert.equal(JSON.parse(String(seen[0].init.body)).to[0], "amelia.hart@example.com")
  })
})
