import Link from "next/link"
import run from "@/content/sample-run.json"
import { SHOP } from "@/content/shop"

const d = run.descriptions
const st = run.stock
const r = run.recovery
const synced = st.inSync + st.copied + st.merged

const LINES: [string, string][] = [
  ["Products checked", String(d.products)],
  ["Unbacked claims in today's copy", String(d.unbackedClaimsToday)],
  ["Template drafts passing every check", `${d.templateDraftsPassing}/${d.products}`],
  ["Stock rows synced by the rules", String(synced)],
  ["Held for a person", String(st.review)],
  ["Reminders blocked: no consent", String(r.blockedNoConsent)],
  ["Reminders held for quiet hours", String(r.heldForQuietHours)],
]

export default function Home() {
  return (
    <>
      <section className="wrap grid items-start gap-8 pt-10 pb-10 sm:pt-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <div className="grid gap-5">
          <p className="eyebrow m-0">Embedded Shopify app · sandbox demo</p>
          <h1 className="m-0 text-4xl leading-[1.08] font-bold sm:text-5xl">Product copy, stock sync and basket reminders, with you signing off</h1>
          <p className="m-0 max-w-2xl text-lg leading-relaxed muted">
            Tillroll takes three admin jobs off a small Shopify shop: descriptions written in the shop&apos;s voice and checked against the product facts,
            stock kept in step with a second sales channel, and reminders about abandoned baskets sent only to customers who agreed to hear from you.
            Nothing is published or sent without a rule or a person saying yes.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/descriptions" className="btn btn-primary">
              Try it on the sandbox shop
            </Link>
            <Link href="/how-it-works" className="btn btn-outline">
              How it works
            </Link>
          </div>
          <p className="m-0 text-sm muted">
            The demo runs on {SHOP.name}, a made-up homeware shop in {SHOP.area}, with no Shopify account and no AI key. It is labelled sandbox wherever
            something would reach Shopify or a customer.
          </p>
        </div>
        <figure className="receipt m-0 p-5 mono text-sm" aria-labelledby="run-caption">
          <figcaption id="run-caption" className="mb-3 border-b border-dashed border-[#c9c7bb] pb-3 text-xs tracking-wider uppercase">
            Sample run · 24 Dec 2026
          </figcaption>
          <dl className="m-0 grid gap-2">
            {LINES.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-3">
                <dt>{k}</dt>
                <dd className="m-0 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 mb-0 border-t border-dashed border-[#c9c7bb] pt-3 font-sans text-xs muted">
            From scripts/sample-run.ts on the sandbox shop, which we wrote to exercise each rule. <Link href="/how-it-works#measured">How this was measured</Link>.
          </p>
        </figure>
      </section>

      <div className="wrap stack">
        <div className="cols cols-3">
          <s-section heading="Descriptions">
            <s-stack gap="base">
              <s-paragraph>Drafts in the brand voice from the product facts. A word-by-word diff against today&apos;s copy, claims the facts don&apos;t back flagged, and nothing published until you approve.</s-paragraph>
              <s-button href="/descriptions">Open descriptions</s-button>
            </s-stack>
          </s-section>
          <s-section heading="Stock sync">
            <s-stack gap="base">
              <s-paragraph>Shopify and a second channel (a CSV or Google Sheet) synced against the last agreed count. Oversells, likely typos and double deliveries wait for you. Low-stock alerts included.</s-paragraph>
              <s-button href="/stock">Open stock sync</s-button>
            </s-stack>
          </s-section>
          <s-section heading="Basket reminders">
            <s-stack gap="base">
              <s-paragraph>Email only to subscribed customers, WhatsApp only to opted-in ones with an approved template. Quiet hours, one message a day, and a 72-hour stop.</s-paragraph>
              <s-button href="/recovery">Open basket reminders</s-button>
            </s-stack>
          </s-section>
        </div>

        <s-section heading="Guardrails">
          <s-unordered-list>
            <s-list-item>No auto-publishing. A description goes live only after a named person approves it, and it is checked again on the server first.</s-list-item>
            <s-list-item>Marketing only with consent, read from Shopify&apos;s own consent fields for each channel at the time of sending.</s-list-item>
            <s-list-item>Claims like eco-friendly, sustainable, natural or handmade are flagged unless the product facts back them, in line with the CMA&apos;s Green Claims Code.</s-list-item>
            <s-list-item>Stock writes fail rather than overwrite when Shopify&apos;s count moved since it was read.</s-list-item>
            <s-list-item>Every webhook is HMAC-checked, and the three mandatory privacy webhooks are handled.</s-list-item>
            <s-list-item>Shopify&apos;s API terms followed: merchant data is never used to train AI, and data is deleted when the shop asks or uninstalls.</s-list-item>
          </s-unordered-list>
        </s-section>

        <s-section heading="What's real and what's sandbox">
          <s-stack gap="base">
            <s-paragraph>
              The rules, checks, sync planner, reminder planner, CSV handling and webhook verification are the real code and run on every click. The Shopify
              connection, the AI writer, Google Sheets, email and WhatsApp are built but switched off here: each needs an account or key, and none has been tested
              against the live service yet.
            </s-paragraph>
            <s-button href="/how-it-works#adapters" variant="tertiary">
              See each connection and what it needs
            </s-button>
          </s-stack>
        </s-section>
      </div>
    </>
  )
}
