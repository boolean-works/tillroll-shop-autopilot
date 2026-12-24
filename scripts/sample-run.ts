/**
 * The numbers on the site come from this run and nowhere else. It runs the real engine over the sandbox shop:
 * today's descriptions through the claim checks, a template draft for every product, a stock sync against the stall
 * sheet, low-stock alerts after it, and the recovery plan for every sample checkout. We wrote the catalogue, the stock
 * figures and the checkouts to exercise each rule, so this shows the rules work, not how a real shop would score.
 *
 *   pnpm sample-run
 */
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { CATALOGUE } from "../src/content/catalogue"
import { CHECKOUTS, DEMO_NOW, SENT_BEFORE } from "../src/content/checkouts"
import { SHOP } from "../src/content/shop"
import { BASELINE, SHOPIFY, STALL_CSV } from "../src/content/stock"
import { checkDescription, proposalText } from "../src/engine/claims"
import { parseStockCsv } from "../src/engine/csv"
import { templateProposal } from "../src/engine/describe"
import { changeRatio, diffWords } from "../src/engine/diff"
import { lowStock } from "../src/engine/lowstock"
import { planRecovery } from "../src/engine/recovery"
import { applyPlan, planSync } from "../src/engine/stock"

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

// Descriptions
const current = CATALOGUE.map((p) => ({ p, flags: checkDescription(p.description, p) }))
const drafts = CATALOGUE.map((p) => {
  const d = templateProposal(p)
  const text = proposalText(d)
  return { p, flags: checkDescription(text, p, { full: true, prose: d.paragraphs.join(" ") }), ratio: changeRatio(diffWords(p.description, text)) }
})
const t0 = performance.now()
for (let i = 0; i < 50; i++) for (const p of CATALOGUE) templateProposal(p)
const draftMs = (performance.now() - t0) / (50 * CATALOGUE.length)

// Stock
const csv = parseStockCsv(STALL_CSV)
const channel = Object.fromEntries(csv.rows.map((r) => [r.sku, r.qty]))
const plan = planSync(BASELINE, SHOPIFY, channel)
const count = (k: string) => plan.filter((a) => a.kind === k).length
const applied = applyPlan(plan)
const alerts = lowStock(CATALOGUE, { ...SHOPIFY, ...applied.shopify }, { threshold: SHOP.lowStockDefault, leadTimeDays: SHOP.leadTimeDays })

// Recovery
const msgs = CHECKOUTS.flatMap((c) => planRecovery(c, DEMO_NOW, SENT_BEFORE))
const by = (s: string) => msgs.filter((m) => m.status === s).length

const out = {
  measured: "2026-12-24",
  how: "scripts/sample-run.ts runs the real engine over the sandbox shop (24 products, the stall's stock sheet, 8 abandoned checkouts). We wrote the catalogue, stock figures and checkouts to exercise each rule.",
  descriptions: {
    products: CATALOGUE.length,
    emptyToday: CATALOGUE.filter((p) => !p.description.trim()).length,
    flaggedToday: current.filter((x) => x.flags.length).length,
    unbackedClaimsToday: current.reduce((n, x) => n + x.flags.filter((f) => f.kind === "unsupported-claim").length, 0),
    templateDraftsPassing: drafts.filter((d) => d.flags.length === 0).length,
    medianNewWords: Math.round(median(drafts.map((d) => d.ratio)) * 100),
    draftMs: Math.round(draftMs * 1000) / 1000,
  },
  stock: {
    skusOnSheet: csv.rows.length,
    badRows: csv.errors.length,
    inSync: count("in-sync"),
    copied: count("push-to-channel") + count("push-to-shopify"),
    merged: count("merge"),
    review: count("review"),
    unmatched: count("unmatched"),
    reviewReasons: plan.filter((a) => a.kind === "review").map((a) => ({ sku: a.sku, why: a.why })),
    lowStock: { out: alerts.filter((a) => a.level === "out").length, low: alerts.filter((a) => a.level === "low").length, watch: alerts.filter((a) => a.level === "watch").length },
  },
  recovery: {
    checkouts: CHECKOUTS.length,
    messagesPlanned: msgs.length,
    due: by("due"),
    scheduled: by("scheduled"),
    sent: by("sent"),
    blockedNoConsent: by("blocked"),
    skipped: by("skipped"),
    heldForQuietHours: msgs.filter((m) => /held until/i.test(m.why)).length,
    movedForDailyCap: msgs.filter((m) => /one message a day/i.test(m.why)).length,
  },
}
writeFileSync(join(import.meta.dirname, "..", "src", "content", "sample-run.json"), `${JSON.stringify(out, null, 2)}\n`)
console.log(JSON.stringify(out, null, 1))
