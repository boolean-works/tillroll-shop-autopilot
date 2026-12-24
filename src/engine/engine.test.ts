import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { CATALOGUE, productBySku } from "@/content/catalogue"
import { CHECKOUTS, DEMO_NOW, SENT_BEFORE } from "@/content/checkouts"
import { SHOP } from "@/content/shop"
import { BASELINE, SHOPIFY, STALL_CSV } from "@/content/stock"
import { checkDescription, proposalText } from "./claims"
import { parseCsv, parseStockCsv, toCsv } from "./csv"
import { proposalHtml, templateProposal } from "./describe"
import { changeRatio, diffWords } from "./diff"
import { lowStock } from "./lowstock"
import type { SyncAction } from "./types"
import { emailFor, planRecovery, whatsappFor } from "./recovery"
import { applyPlan, planSync } from "./stock"
import { fromLondon, london, outsideQuietHours } from "./time"

const channel = () => Object.fromEntries(parseStockCsv(STALL_CSV).rows.map((r) => [r.sku, r.qty]))

describe("word diff", () => {
  it("marks added and removed words and rebuilds both sides", () => {
    const ops = diffWords("A nice mug.", "A speckled stoneware mug.")
    assert.equal(ops.filter((o) => o.type !== "add").map((o) => o.text).join(""), "A nice mug.")
    assert.equal(ops.filter((o) => o.type !== "del").map((o) => o.text).join(""), "A speckled stoneware mug.")
    assert.ok(ops.some((o) => o.type === "del" && o.text.includes("nice")))
    assert.ok(changeRatio(ops) > 0.3)
  })
})

describe("CSV", () => {
  it("parses quotes, doubled quotes, CRLF and a BOM", () => {
    assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n'), [["a", "b"], ["x, y", 'say "hi"']])
  })
  it("reads the stall sheet and reports bad rows instead of guessing", () => {
    const r = parseStockCsv(STALL_CSV)
    assert.equal(r.rows.length, 24)
    assert.deepEqual(r.errors, [{ line: 26, message: "No SKU." }])
    const bad = parseStockCsv("sku,qty\nA,1\nA,2\nB,two\nC,-1\n")
    assert.equal(bad.rows.length, 0)
    assert.equal(bad.errors.length, 3)
    assert.match(parseStockCsv("name,price\nx,1").errors[0].message, /Need a SKU column/)
  })
  it("escapes cells a spreadsheet would run as formulas", () => {
    assert.equal(toCsv([["=HYPERLINK(1)", "-3", "+x", "@y", "ok, fine"]]), `'=HYPERLINK(1),-3,'+x,'@y,"ok, fine"\r\n`)
  })
  it("the downloadable sample matches the one the demo uses", () => {
    assert.equal(readFileSync("public/samples/stall-stock.csv", "utf8"), STALL_CSV)
  })
})

describe("stock sync", () => {
  const plan = planSync(BASELINE, SHOPIFY, channel())
  const by = (sku: string) => plan.find((a) => a.sku === sku) as Extract<SyncAction, { why: string }>
  it("copies one-sided changes, merges two-sided sales, and holds the risky ones", () => {
    assert.deepEqual(by("PP-MUG-SPK"), { kind: "push-to-channel", sku: "PP-MUG-SPK", from: 14, to: 11, why: "3 sold in Shopify since the last sync." })
    assert.equal(by("PP-BOWL-SRV").kind, "push-to-shopify")
    assert.deepEqual([by("PP-TT-OAT").kind, (by("PP-TT-OAT") as { to: number }).to], ["merge", 4])
    assert.deepEqual([by("PP-CDL-SEA").kind, (by("PP-CDL-SEA") as { to: number }).to], ["merge", 12])
    assert.match(by("PP-LGT-RAT").why, /Oversold by 1/)
    assert.match(by("PP-GLS-TUM").why, /typo/)
    assert.match(by("PP-BRD-OAK").why, /Both sides went up/)
    assert.equal(by("PP-PLT-DIN").kind, "unmatched")
    assert.equal(by("PP-MUG-BLU").kind, "unmatched")
    assert.equal(by("PP-TWL-WAF").kind, "in-sync")
  })
  it("applies the plan, holding reviews until a person decides", () => {
    const r = applyPlan(plan)
    assert.deepEqual(r.held.sort(), ["PP-BRD-OAK", "PP-GLS-TUM", "PP-LGT-RAT"])
    assert.equal(r.shopify["PP-TT-OAT"], 4)
    assert.equal(r.base["PP-MUG-SPK"], 11)
    const decided = applyPlan(plan, { "PP-LGT-RAT": 0, "PP-GLS-TUM": 7, "PP-BRD-OAK": 10 })
    assert.deepEqual(decided.held, [])
    assert.equal(decided.channel["PP-GLS-TUM"], 7)
  })
})

describe("low stock", () => {
  it("flags out, low and running-out-soon after a sync", () => {
    const after = { ...applyPlan(planSync(BASELINE, SHOPIFY, channel()), { "PP-LGT-RAT": 0, "PP-GLS-TUM": 7, "PP-BRD-OAK": 10 }).shopify, "PP-PLT-DIN": 12 }
    const alerts = lowStock(CATALOGUE, after, { threshold: SHOP.lowStockDefault, leadTimeDays: SHOP.leadTimeDays })
    const lv = Object.fromEntries(alerts.map((a) => [a.sku, a.level]))
    assert.equal(lv["PP-LGT-RAT"], "out")
    assert.equal(lv["PP-TT-OAT"], "low")
    assert.equal(lv["PP-POT-TER"], "low")
    assert.equal(lv["PP-LMP-CER"], "low")
    assert.equal(lv["PP-WRP-BEE"], "watch")
    assert.equal(lv["PP-TWL-WAF"], undefined)
  })
})

describe("descriptions", () => {
  it("flags unbacked claims in today's copy", () => {
    const f = (sku: string) => checkDescription(productBySku(sku)!.description, productBySku(sku)!).map((x) => x.kind)
    assert.ok(f("PP-BOWL-SRV").includes("unsupported-claim"))
    assert.ok(f("PP-BOWL-SRV").includes("exclamation"))
    assert.ok(f("PP-WRP-BEE").filter((k) => k === "unsupported-claim").length >= 2)
    assert.ok(f("PP-LGT-RAT").includes("unsupported-claim"))
    assert.ok(f("PP-PRT-WPD").includes("banned-word"))
    assert.deepEqual(f("PP-THR-HRB"), [])
    assert.deepEqual(f("PP-CH-BRS"), [])
  })
  it("backed claims pass: recycled glass, woven in Wales, poured by hand in Brighton", () => {
    assert.deepEqual(checkDescription("Made from 100% recycled glass.", productBySku("PP-GLS-TUM")!), [])
    assert.deepEqual(checkDescription("Woven in Wales from pure new wool.", productBySku("PP-THR-HRB")!), [])
    assert.deepEqual(checkDescription("Poured by hand in Brighton.", productBySku("PP-CDL-SEA")!), [])
    assert.equal(checkDescription("Made in Italy.", productBySku("PP-CDL-SEA")!)[0].kind, "unsupported-claim")
  })
  it("every template draft passes every check, and its HTML is escaped", () => {
    for (const p of CATALOGUE) {
      const d = templateProposal(p)
      const flags = checkDescription(proposalText(d), p, { full: true, prose: d.paragraphs.join(" ") })
      assert.deepEqual(flags, [], `${p.sku}: ${flags.map((x) => x.text).join("; ")}`)
    }
    assert.equal(proposalHtml({ paragraphs: ["<b>x</b> & y"], bullets: [] }), "<p>&lt;b&gt;x&lt;/b&gt; &amp; y</p>")
  })
})

describe("UK time", () => {
  it("knows GMT and BST, including the spring and autumn changes", () => {
    assert.equal(london(Date.parse("2027-03-13T10:00:00Z")).h, 10)
    assert.equal(london(Date.parse("2027-06-01T10:00:00Z")).h, 11)
    assert.equal(new Date(fromLondon(2027, 3, 28, 8)).toISOString(), "2027-03-28T07:00:00.000Z")
    assert.equal(new Date(fromLondon(2027, 10, 31, 8)).toISOString(), "2027-10-31T08:00:00.000Z")
  })
  it("holds quiet-hours messages until 8 am", () => {
    assert.equal(new Date(outsideQuietHours(Date.parse("2027-03-13T03:15:00Z"))).toISOString(), "2027-03-13T08:00:00.000Z")
    assert.equal(new Date(outsideQuietHours(Date.parse("2027-03-13T21:30:00Z"))).toISOString(), "2027-03-14T08:00:00.000Z")
    assert.equal(new Date(outsideQuietHours(Date.parse("2027-03-27T22:00:00Z"))).toISOString(), "2027-03-28T07:00:00.000Z")
  })
})

describe("abandoned checkout recovery", () => {
  const plan = (n: number) => planRecovery(CHECKOUTS.find((c) => c.id === `sbx-${1000 + n}`)!, DEMO_NOW, SENT_BEFORE)
  const st = (n: number) => plan(n).map((m) => `${m.step}:${m.status}`)
  it("emails only subscribed customers, WhatsApps only opted-in ones", () => {
    assert.deepEqual(st(1), ["email-1:due", "whatsapp-1:blocked", "email-2:scheduled"])
    assert.deepEqual(st(2), ["email-1:blocked", "whatsapp-1:scheduled", "email-2:blocked"])
    assert.deepEqual(st(3), ["email-1:blocked", "whatsapp-1:blocked", "email-2:blocked"])
    assert.deepEqual(st(7), ["email-1:blocked", "whatsapp-1:due", "email-2:blocked"])
    assert.match(plan(7)[0].why, /double opt-in pending/)
  })
  it("respects quiet hours, one message a day, placed orders and the 72-hour limit", () => {
    assert.equal(plan(4)[0].dueAt, "2027-03-13T08:00:00.000Z")
    assert.match(plan(4)[0].why, /held until 8 am/i)
    assert.deepEqual(st(5), ["email-1:sent", "whatsapp-1:scheduled", "email-2:scheduled"])
    assert.equal(plan(5)[1].dueAt, "2027-03-13T12:00:00.000Z")
    assert.equal(plan(5)[2].dueAt, "2027-03-14T12:00:00.000Z")
    assert.deepEqual(st(6), ["email-1:skipped", "whatsapp-1:skipped", "email-2:skipped"])
    assert.deepEqual(st(8), ["email-1:sent", "whatsapp-1:skipped", "email-2:sent"])
  })
  it("builds the email and the WhatsApp template message", () => {
    const e = emailFor(CHECKOUTS[0], "email-1", CATALOGUE)
    assert.equal(e.to, "amelia.hart@example.com")
    assert.match(e.text, /Unsubscribe/)
    assert.match(e.text, /Stoneware serving bowl/)
    const w = whatsappFor(CHECKOUTS[1], CATALOGUE)
    assert.equal(w.template, "basket_reminder")
    assert.deepEqual(w.params, ["Rohan", "herringbone wool throw"])
    assert.match(w.body, /Reply STOP/)
  })
})
