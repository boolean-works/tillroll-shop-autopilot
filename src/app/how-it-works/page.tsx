import type { Metadata } from "next"
import { AdapterStatus } from "@/components/adapter-status"
import { PageIntro } from "@/components/page-intro"
import run from "@/content/sample-run.json"
import { SHOP, VOICE } from "@/content/shop"
import { SOURCES } from "@/content/sources"
import { CLAIM_RULES } from "@/engine/claims"
import { DEFAULT_RECOVERY, WA_TEMPLATE } from "@/engine/recovery"
import { DEFAULT_RULES } from "@/engine/stock"
import { CHECKED } from "@/lib/site"

export const metadata: Metadata = {
  title: "How it works",
  description: "How Tillroll's description checks, stock sync rules and consent-gated reminders work, what was measured and how, each connection and what it needs, and the sources behind every rule.",
}

const d = run.descriptions
const st = run.stock
const r = run.recovery

const MEASURED: [string, string, string][] = [
  ["Products in the sandbox catalogue", String(d.products), "Homeware products we wrote, each with facts (material, size, care, origin, backed claims)."],
  ["Products with no description today", String(d.emptyToday), "Empty descriptions in the starting catalogue."],
  ["Products whose current copy is flagged", String(d.flaggedToday), "Today's descriptions run through the same checks as new drafts (without the length rules)."],
  ["Unbacked claims found in today's copy", String(d.unbackedClaimsToday), "Claims such as eco-friendly, natural or made in Italy that the product facts don't back."],
  ["Template drafts that pass every check", `${d.templateDraftsPassing} of ${d.products}`, "Claims, banned words, length (60 to 110 words of prose), size and care all pass."],
  ["Median share of new words per draft", `${d.medianNewWords}%`, "Word diff between today's copy and the draft."],
  ["Time to write a template draft", `${d.draftMs} ms`, "Average over 50 runs of all 24 products on the build machine. The AI writer is slower and was not timed (no key)."],
  ["Stall sheet rows read", `${st.skusOnSheet} (${st.badRows} rejected)`, "The rejected row has no SKU; it is reported, not guessed."],
  ["SKUs synced by the rules", String(st.inSync + st.copied + st.merged), `${st.inSync} already matched, ${st.copied} copied from one side, ${st.merged} with sales on both sides merged.`],
  ["Held for a person", String(st.review), st.reviewReasons.map((x) => `${x.sku}: ${x.why}`).join(" ")],
  ["On one side only", String(st.unmatched), "Listed and left alone; nothing is created automatically."],
  ["Low-stock alerts after the sync", `${st.lowStock.low} low, ${st.lowStock.watch} watch`, `Alert level ${SHOP.lowStockDefault} unless set per product; watch = runs out within the ${SHOP.leadTimeDays}-day restock time.`],
  ["Reminder messages planned", `${r.messagesPlanned} for ${r.checkouts} checkouts`, "Three steps per checkout, at Saturday 13 March 2027, 10 am on the demo clock."],
  ["Blocked for missing consent", String(r.blockedNoConsent), "Email without SUBSCRIBED, or WhatsApp without an opt-in."],
  ["Not sent (order placed or too old)", String(r.skipped), "The order was completed, or the checkout is more than 72 hours old."],
  ["Held for quiet hours / moved for the daily cap", `${r.heldForQuietHours} / ${r.movedForDailyCap}`, "Nothing between 9 pm and 8 am; at most one message a day per customer."],
]

const ADAPTERS: { name: string; k: "shopify" | "claude" | "sheets" | "email" | "whatsapp" | "adminToken"; env: string; needs: string }[] = [
  { name: "Shopify (embedded app, Admin GraphQL 2026-10)", k: "shopify", env: "SHOPIFY_API_KEY, SHOPIFY_API_SECRET, SHOPIFY_LOCATION_ID, SHOPIFY_API_VERSION (optional), SHOPIFY_API_SECRET_PREVIOUS (during a rotation)", needs: "A Shopify Partner account, an app, and a development store; protected customer data access for the reminder links." },
  { name: "Admin token (scripts and scheduled runs)", k: "adminToken", env: "TILLROLL_ADMIN_TOKEN (16+ characters), SHOPIFY_SHOP, SHOPIFY_ACCESS_TOKEN", needs: "A custom app's access token for one shop." },
  { name: "Claude writer", k: "claude", env: "ANTHROPIC_API_KEY, TILLROLL_MODEL (default claude-opus-5-5)", needs: "An Anthropic API key. Tested here only against a fake client." },
  { name: "Google Sheets (second channel)", k: "sheets", env: "GOOGLE_SERVICE_ACCOUNT_JSON, TILLROLL_SHEET_ID, TILLROLL_SHEET_RANGE (default Stock!A:B)", needs: "A Google Cloud service account, with the sheet shared to its email address." },
  { name: "Email (Resend)", k: "email", env: "RESEND_API_KEY, TILLROLL_EMAIL_FROM", needs: "A Resend account and a verified sending domain." },
  { name: "WhatsApp Cloud API", k: "whatsapp", env: "WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_GRAPH_VERSION (default v27.0)", needs: `A Meta WhatsApp Business account, a phone number, and an approved MARKETING template named ${WA_TEMPLATE.name}.` },
]

export default function Page() {
  return (
    <>
      <PageIntro eyebrow="How it works" title="The rules, what was measured, and what each connection needs">
        <p className="m-0">
          Everything on this page comes from the code that runs the demo. Rules that can change (Shopify&apos;s platform, UK marketing law, WhatsApp policy) are
          linked to their source with the date we read it.
        </p>
      </PageIntro>
      <div className="wrap stack">
        <s-section heading="What was measured, and how" id="measured">
          <s-stack gap="base">
            <s-paragraph>scripts/sample-run.ts runs the real engine over the sandbox shop: 24 products, the stall&apos;s stock sheet and 8 abandoned checkouts.</s-paragraph>
            <s-paragraph>We wrote the catalogue, stock figures and checkouts to exercise each rule, so these numbers show the rules working on sample data.</s-paragraph>
            <s-paragraph>{`Measured 24 Dec 2026. They are not results from a real shop.`}</s-paragraph>
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Measure</s-table-header>
                <s-table-header listSlot="kicker">Result</s-table-header>
                <s-table-header listSlot="labeled">How</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {MEASURED.map(([a, b, c]) => (
                  <s-table-row key={a}>
                    <s-table-cell>{a}</s-table-cell>
                    <s-table-cell>{b}</s-table-cell>
                    <s-table-cell>{c}</s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          </s-stack>
        </s-section>

        <s-section heading="Descriptions: drafts, checks and approval" id="descriptions">
          <s-stack gap="base">
            <s-paragraph>{`The brand voice: ${VOICE.summary}`}</s-paragraph>
            <s-unordered-list>
              {VOICE.rules.map((x) => (
                <s-list-item key={x}>{x}</s-list-item>
              ))}
            </s-unordered-list>
            <s-paragraph>
              Two writers. The template writer builds a draft only from the product facts, so it cannot invent a claim. The Claude writer (when a key is set)
              writes in the brand voice through a strict tool schema at low effort, with the API&apos;s server-side fallback. Every draft from either goes through
              the same checks, a person reviews a word diff against today&apos;s copy, and approval and publishing are separate clicks. The publish route checks
              again and refuses a draft that still has an unbacked claim, a banned word or a price.
            </s-paragraph>
            <s-paragraph>{`Claims flagged unless the product facts back them: ${CLAIM_RULES.map((c) => c.label).join(", ")}, plus "made in" a place the facts don't name.`}</s-paragraph>
            <s-paragraph>
              Why this matters: the CMA&apos;s Green Claims Code says environmental claims must be truthful and substantiated, the CMA has been able to fine directly
              since April 2025 (up to 10% of turnover), and the ASA has ruled an unevidenced &ldquo;handmade in Italy&rdquo; misleading.
            </s-paragraph>
            <s-paragraph>
              Under Shopify&apos;s API terms, merchant data is never used to train or improve an AI model, and an AI provider is used only on terms that keep the data
              confidential and limited to providing the service.
            </s-paragraph>
          </s-stack>
        </s-section>

        <s-section heading="Stock sync: the conflict rules" id="stock">
          <s-stack gap="base">
            <s-paragraph>Both sides are compared with the last count they agreed on (the baseline). For each SKU:</s-paragraph>
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Situation</s-table-header>
                <s-table-header listSlot="labeled">What Tillroll does</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {[
                  ["Only one side changed", "Copy that count to the other side."],
                  ["Both sides sold", "Add both changes to the baseline (they sell from the same shelf)."],
                  ["Both sides sold and the result is below zero", "Hold for a person: it's an oversell, and someone needs contacting."],
                  ["Both sides went up", "Hold for a person: was one delivery entered twice?"],
                  [`One side moved more than ${DEFAULT_RULES.maxSwing} units`, "Hold for a person: probably a typo."],
                  ["First sync and the sides disagree", "Hold for a person, suggesting the lower count."],
                  ["SKU on one side only", "List it and leave it alone; nothing is created."],
                ].map(([a, b]) => (
                  <s-table-row key={a}>
                    <s-table-cell>{a}</s-table-cell>
                    <s-table-cell>{b}</s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
            <s-paragraph>
              On a real shop the plan is worked out again on the server from fresh reads, and each Shopify write uses inventorySetQuantities with
              changeFromQuantity and an idempotency key: if a sale lands between the read and the write, Shopify refuses the write instead of losing the sale.
              Sheets written back are formula-safe (cells starting with = + - @ are escaped).
            </s-paragraph>
          </s-stack>
        </s-section>

        <s-section heading="Basket reminders: consent first" id="recovery">
          <s-stack gap="base">
            <s-unordered-list>
              {DEFAULT_RECOVERY.steps.map((x) => (
                <s-list-item key={x.id}>{`${x.label}: ${x.afterMin >= 60 ? `${x.afterMin / 60} hour${x.afterMin === 60 ? "" : "s"}` : `${x.afterMin} minutes`} after the checkout.`}</s-list-item>
              ))}
              <s-list-item>{`Nothing from ${DEFAULT_RECOVERY.quietStartH - 12} pm to ${DEFAULT_RECOVERY.quietEndH} am UK time, at most one message per customer every ${DEFAULT_RECOVERY.minGapH} hours, nothing after ${DEFAULT_RECOVERY.expireAfterH} hours or once the order is placed.`}</s-list-item>
            </s-unordered-list>
            <s-paragraph>
              Email goes only to customers whose Shopify email marketing state is SUBSCRIBED. Under PECR regulation 22 marketing email needs prior consent; the
              soft opt-in is narrow (the ICO says browsing isn&apos;t enough), so Tillroll doesn&apos;t rely on it. We treat a reminder to finish a purchase as marketing.
              That is our reading of the ICO&apos;s guidance, not legal advice. PECR fines now reach £17.5m or 4% of turnover.
            </s-paragraph>
            <s-paragraph>
              {`WhatsApp goes only to customers whose Shopify WhatsApp marketing consent is SUBSCRIBED, using the approved "${WA_TEMPLATE.name}" template. Meta classes basket reminders as MARKETING, its policy requires opt-in, and every message says to reply STOP.`}
            </s-paragraph>
            <s-paragraph>
              Shopify&apos;s API terms let an app contact a shop&apos;s customers only with consent, so the merchant agreement must allow Tillroll to send reminders on the
              shop&apos;s behalf. The reminder link needs Shopify&apos;s approval for protected customer data (name, email, phone and address).
            </s-paragraph>
          </s-stack>
        </s-section>

        <s-section heading="Inside Shopify" id="shopify">
          <s-unordered-list>
            <s-list-item>The interface uses Shopify&apos;s Polaris web components (polaris-2.js). Inside the admin, App Bridge loads first and adds an ID token to every request the app makes to its own server.</s-list-item>
            <s-list-item>The server checks the ID token (HS256, expiry, audience, issuer and destination), then swaps it for an expiring offline access token, as Shopify requires for apps created from 1 Dec 2026.</s-list-item>
            <s-list-item>Scopes: read_products, write_products, read_inventory, write_inventory, read_locations, read_orders, read_customers. They are declared in shopify.app.toml together with the webhooks.</s-list-item>
            <s-list-item>Product facts come from product metafields in a &ldquo;tillroll&rdquo; namespace (material, dimensions, care, made_in, claims with evidence). A product without material, size and care gets no draft.</s-list-item>
          </s-unordered-list>
        </s-section>

        <s-section heading="Connections" id="adapters">
          <s-stack gap="base">
            <s-paragraph>Each connection stays off until its own environment variables are set. None has been tested against the live service: all are unverified.</s-paragraph>
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Connection</s-table-header>
                <s-table-header listSlot="kicker">Status</s-table-header>
                <s-table-header listSlot="labeled">Environment variables</s-table-header>
                <s-table-header listSlot="inline">Needs</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {ADAPTERS.map((a) => (
                  <s-table-row key={a.name}>
                    <s-table-cell>{a.name}</s-table-cell>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small-200">
                        <s-badge tone="caution">Unverified</s-badge>
                        <AdapterStatus k={a.k} />
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>{a.env}</s-table-cell>
                    <s-table-cell>{a.needs}</s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          </s-stack>
        </s-section>

        <s-section heading="Limits" id="limits">
          <s-unordered-list>
            <s-list-item>The real path keeps access tokens, the sync baseline, the sent-message log and seen webhook ids in memory per server instance. A real install needs a database; until then a restart forgets them (the next sync then holds every disagreement for review).</s-list-item>
            <s-list-item>Rate limits are per server instance, in memory: enough for a public demo, not a guarantee.</s-list-item>
            <s-list-item>Shopify deprecates the InventoryLevel reads used here in API version 2027-01. They keep working for now, and the read sits behind one function so it can be swapped.</s-list-item>
            <s-list-item>The public demo loads Polaris from Shopify&apos;s CDN outside the admin. Shopify documents this for pages such as login screens, but the licence for a standalone demo isn&apos;t spelled out, so the demo carries its own branding and says it isn&apos;t made or endorsed by Shopify.</s-list-item>
            <s-list-item>The sandbox shop, its stock and its customers were written to show each rule. Real catalogues will have messier facts, and the checks only know the words they were given.</s-list-item>
            <s-list-item>The legal notes are our reading of the sources below, not legal advice.</s-list-item>
          </s-unordered-list>
        </s-section>

        <s-section heading={`Sources (checked ${CHECKED})`} id="sources">
          <s-stack gap="large-100">
            {SOURCES.map((g) => (
              <s-stack key={g.group} gap="small-200">
                <s-heading>{g.group}</s-heading>
                <s-unordered-list>
                  {g.items.map((x) => (
                    <s-list-item key={x.url}>
                      <s-link href={x.url}>{x.title}</s-link>
                      {` (read ${x.read}). ${x.note}`}
                    </s-list-item>
                  ))}
                </s-unordered-list>
              </s-stack>
            ))}
          </s-stack>
        </s-section>
      </div>
    </>
  )
}
