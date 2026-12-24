# Tillroll

**Product copy, stock sync and basket reminders for a small Shopify shop, with you signing off.**

Tillroll is an embedded Shopify app that takes three admin jobs off a small shop:

- **Product descriptions** written in the shop's voice and checked against the product facts. A person reviews a word-by-word diff and approves each one. Nothing is published automatically.
- **Stock kept in step** between Shopify and a second sales channel (a CSV or a Google Sheet), with clear conflict rules. Anything risky waits for a person. Low-stock alerts are included.
- **Abandoned-checkout reminders** by email, and by WhatsApp only for customers who opted in, using an approved template. Consent is checked per channel in Shopify before anything is sent.

It's built for a small independent shop on Shopify that also sells somewhere else: a market stall, a pop-up or a second shop till. The owner does the admin in the evenings.

**Live demo:** https://tillroll-shop-autopilot.vercel.app (a labelled sandbox shop; no Shopify account or AI key needed)

![Tillroll: a description draft compared with today's copy, and stock conflicts waiting for a decision](screenshots/cover.png)

## What it does

### Descriptions (`/descriptions`)
- Two writers:
  - The **template writer** builds a draft only from the product facts (material, size, colour, care, origin, maker, and claims with the evidence behind them), so it can't invent a claim.
  - The **Claude writer**, when `ANTHROPIC_API_KEY` is set, writes in the brand voice through a strict tool schema at low effort, with the API's server-side fallback.
- Every draft, from either writer, goes through the same checks:
  - **Unbacked claims**: eco-friendly, sustainable, natural, organic, recycled, recyclable, biodegradable, plastic-free, carbon neutral, ethical, vegan, non-toxic, handmade or "by hand", "lasts forever", best-selling, and "made in" a place the facts don't name.
  - **Brand voice**: banned words, superlatives, exclamation marks, prices or discounts, US spelling, length (60 to 110 words), and size and care included.
- **Review screen:** today's description and its problems, the facts, and a word diff (removed words struck through, new words underlined, labelled for screen readers). You can edit the text with checks re-run live.
- **Approve and publish are separate clicks.** Approval needs a name. The publish route checks again and refuses a draft that still has an unbacked claim, a banned word or a price.
  - On the demo, publishing goes to a sandbox catalogue in the browser and shows the exact HTML a real install sends to Shopify (`productUpdate`, `descriptionHtml`).

### Stock sync (`/stock`)
- A three-way sync: both sides are compared with the last count they agreed on.
  - Only one side changed: copy it across.
  - Both sides sold: add both changes to the baseline, because both channels sell from the same shelf.
  - **Held for a person:** an oversell (the result is below zero), both sides going up (a delivery entered twice?), a jump of more than 25 units (a likely typo), and a first sync where the two sides disagree.
  - SKUs on one side only are listed and left alone. Nothing is created.
- **The second channel** is any CSV with a SKU and a quantity column, uploaded through a drop zone, pasted, or read from a Google Sheet. Bad rows (no SKU, not a whole number, negative, duplicate) are listed, never guessed. Written-back sheets keep every other column and escape formula cells.
- **On a real shop** the plan is recomputed on the server from fresh reads. Writes use `inventorySetQuantities` with `changeFromQuantity` and an `@idempotent` key, so a sale that lands mid-sync makes the write fail instead of being lost.
- **Low-stock alerts:**
  - **Out:** none left.
  - **Low:** at or under the alert level (the shop default or per product).
  - **Watch:** the last 28 days' sales would run it out before a 14-day restock arrives.

### Basket reminders (`/recovery`)
- **Steps:** an email at 1 hour, a WhatsApp template at 3 hours, and a last email at 24 hours.
- **Email** only when Shopify's `defaultEmailAddress.marketingState` is `SUBSCRIBED`. We treat a reminder to finish a purchase as marketing (our reading of the ICO's guidance), and Tillroll doesn't rely on PECR's soft opt-in.
- **WhatsApp** only when Shopify's `defaultPhoneNumber.whatsAppMarketingConsent.state` is `SUBSCRIBED`. It uses the approved `basket_reminder` template (category MARKETING), which says "Reply STOP".
- **Timing rules:** nothing between 9 pm and 8 am UK time, at most one message per customer a day across both channels, and nothing after 72 hours or once the order is placed.
- **The demo** has a clock you can move on, per-channel consent badges, the reason for every message's status, and email and WhatsApp previews. "Mark due messages as sent" records them in the browser only.

### Webhooks (`/webhooks`)
- Each delivery is checked in this order:
  1. No secret configured: 503.
  2. HMAC-SHA256 of the raw body, base64, compared in constant time; the previous secret is accepted during a rotation. No match: 401.
  3. The body must be a JSON object, or it's a 401 too.
  4. A repeated `X-Shopify-Webhook-Id` is acknowledged and ignored.
- **The three mandatory privacy webhooks:**
  - `customers/data_request` collects what Tillroll holds about the customer for the merchant to pass on.
  - `customers/redact` deletes that customer's checkouts and message records.
  - `shop/redact` deletes everything held for the shop.
- `app/uninstalled` drops the shop's access token.
- **Sandbox tester:** the server signs a payload with a throwaway key, can tamper with it or deliver it twice, then runs the same handler the real endpoint uses.

### What the sandbox shop shows
**Pebble & Plinth**, a made-up homeware shop in North Laine, Brighton: 24 products, the Saturday market stall's stock sheet and 8 abandoned checkouts. We wrote each one to exercise a rule. `scripts/sample-run.ts` runs the real engine over it and writes `src/content/sample-run.json`, the only source of numbers on the site (measured 24 Dec 2026):

| Measure | Result |
|---|---|
| Products with no description / flagged today | 7 / 5 |
| Unbacked claims found in today's copy | 11 |
| Template drafts passing every check | 24 of 24 |
| Stall sheet rows read | 24 (1 rejected: no SKU) |
| SKUs synced by the rules | 20 (11 matched, 6 copied, 3 merged) |
| Held for a person | 3: an oversell, a likely typo (+63), a delivery entered twice |
| One side only | 2 |
| Reminder messages planned for 8 checkouts | 24: 3 due, 5 scheduled, 3 already sent, 9 blocked for consent, 4 not sent |

These show the rules working on sample data. They are not results from a real shop.

## How it's built

- **Next.js 16** (App Router, `cacheComponents`), TypeScript strict, Tailwind v4, pnpm.
- **Shopify Polaris web components v2** (`polaris-2.js` from Shopify's CDN) for the app UI. Polaris React is deprecated, and its repository was archived in September 2026. Notes:
  - Types come from `@shopify/polaris-types` (which extends React's JSX), with React 19 event props (`onInput`, `onChange`, `onClick`).
  - Polaris sizes controls for the pointer: 44 px on touch screens, 28 px with a mouse.
- **App Bridge** loads only in an embedded build (when `SHOPIFY_API_KEY` is set at build time). On a standalone page it throws, so the public demo never loads it.
- **Chrome stays plain HTML.** The public demo's header, footer and page intros are plain HTML with Tillroll's own branding. Polaris loads deferred, and undefined elements stay hidden until it arrives, so the first paint isn't blocked by Shopify's 175 KB script and nothing shifts. Parts React builds in the browser wait for `customElements.whenDefined`.
- **Server-side Shopify path** (`src/lib/shopify.ts`):
  - It checks the App Bridge ID token (HS256; expiry, not-before, audience, issuer and destination).
  - It swaps the token for an **expiring offline access token** (`expiring=1`, rotating refresh token), which Shopify requires for apps created from 1 Dec 2026.
  - It calls Admin GraphQL **2026-10**: `products` with `tillroll` metafields as the facts, `productUpdate`, `location.inventoryLevels`, `inventorySetQuantities` and `abandonedCheckouts` with the consent fields.
  - A 401 sets `X-Shopify-Retry-Invalid-Session-Request`, so App Bridge retries with a fresh token.
- **`shopify.app.toml`** declares the scopes (`read_products, write_products, read_inventory, write_inventory, read_locations, read_orders, read_customers`) and the webhook subscriptions, including `compliance_topics`.
- **Engine** (`src/engine/`): pure TypeScript with no I/O. It covers claims, the word diff, CSV parsing, the sync planner, low stock, the reminder planner and UK time.

## Run it locally

```bash
pnpm install
pnpm dev            # http://localhost:3000
pnpm sample-run     # re-measure; writes src/content/sample-run.json
pnpm build && pnpm start
```

Node 20+ and pnpm 12. The demo needs no environment variables.

## Environment variables

Every connection is off until its own variables are set. None is needed for the demo.

| Variable | What it turns on |
|---|---|
| `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET` | The embedded app: App Bridge in the page, ID-token checks, token exchange, webhook HMAC. |
| `SHOPIFY_API_SECRET_PREVIOUS` | Accept webhooks signed with the old secret during a rotation. |
| `SHOPIFY_LOCATION_ID` | The Shopify location the second channel mirrors. |
| `SHOPIFY_API_VERSION` | Admin API version (default `2026-10`). |
| `TILLROLL_ADMIN_TOKEN` (16+ chars), `SHOPIFY_SHOP`, `SHOPIFY_ACCESS_TOKEN` | Scripts and scheduled runs for one shop with a custom app's token. |
| `ANTHROPIC_API_KEY`, `TILLROLL_MODEL` | The Claude writer (default model `claude-opus-5-5`). |
| `GOOGLE_SERVICE_ACCOUNT_JSON`, `TILLROLL_SHEET_ID`, `TILLROLL_SHEET_RANGE` | Google Sheets as the second channel (default range `Stock!A:B`). |
| `RESEND_API_KEY`, `TILLROLL_EMAIL_FROM` | Reminder emails through Resend. |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_GRAPH_VERSION` | WhatsApp Cloud API template sends (default `v27.0`). |

`GET /api/status` reports which are on (true or false only, never a value).

## API

All routes are rate-limited per address and size-limited. Without Shopify credentials they work on the sandbox only.

| Route | Does |
|---|---|
| `POST /api/describe` | Drafts for up to 6 product ids (`writer: "template" \| "claude"`). Says when the AI writer is off. |
| `POST /api/describe/publish` | Re-checks an approved draft; returns the HTML (sandbox) or calls `productUpdate` (real shop). |
| `POST /api/sync/plan` | Plans a sync from a CSV (or the connected sheet and Shopify's counts). Writes nothing. |
| `POST /api/sync/apply` | Re-plans from fresh reads and applies, with your decisions for held items. |
| `POST /api/recovery/plan` | The reminder plan for every checkout. |
| `POST /api/recovery/run` | Sends due reminders on a real shop (403 on the public demo). |
| `POST /api/webhooks` | Shopify's webhook endpoint, including the compliance topics. |
| `POST /api/webhooks/demo` | The sandbox signer and tester. |
| `GET /api/status` | Which connections are on. |

## Adapters

All are built and switched off on the demo. **None has been tested against the live service: all are unverified.**

| Adapter | Status | Needs |
|---|---|---|
| Shopify embedded app + Admin GraphQL 2026-10 | **unverified** | A Shopify Partner account, an app and a development store; protected customer data approval (name, email, phone, address) for the reminder link. |
| Claude writer | **unverified** (tested with a fake client only) | An Anthropic API key. |
| Google Sheets | **unverified** | A Google Cloud service account, with the sheet shared to it. |
| Email (Resend) | **unverified** | A Resend account and a verified sending domain. |
| WhatsApp Cloud API | **unverified** | A Meta WhatsApp Business account, a number, and an approved MARKETING template `basket_reminder`. |

## Guardrails

- **No auto-publishing.** A description goes live only after a named person approves it, and the server checks it again first.
- **Marketing only with consent,** read from Shopify's own consent fields per channel, at planning time and again at send time.
- **The public demo never sends** an email or a WhatsApp message, and never writes to Shopify. Real sends need the admin token or a verified Shopify session.
- **Claims must be backed by the product facts,** following the CMA Green Claims Code (truthful, substantiated). The CMA has fined directly since April 2025, up to 10% of turnover, and the ASA has ruled an unevidenced "handmade in Italy" misleading.
- **Shopify API terms:** merchant data is never used to train or improve an AI model. An AI provider is used only on terms that keep the data confidential and limited to the service. Customers are contacted only with consent (the merchant agreement must allow reminders). Data is deleted on request and within 30 days of uninstall.
- **Sync safety:** stock writes fail rather than overwrite a count that moved, and SKUs on one side only are never created.
- **Webhooks:** every delivery is HMAC-checked before it is read. Secrets live in environment variables and are never printed or returned.

## Limits

- **In-memory state:** the real path keeps access tokens, the sync baseline, the sent log and seen webhook ids in memory per instance. A real install needs a database. Until then a restart forgets them, and the next sync holds every disagreement for review.
- **Rate limits** are in memory, per instance.
- **Deprecated reads:** Shopify deprecates the `InventoryLevel` reads used here in API 2027-01. They still work, and the read sits behind one function.
- **Polaris licence:** the public demo loads Polaris outside the admin. Shopify documents this for pages such as login screens, but the licence for a standalone demo isn't spelled out. The demo therefore carries its own branding and says it isn't made or endorsed by Shopify.
- **Sample data:** the sandbox shop, stock and customers were written to show each rule. The claim checks only know the words they list.
- **Not legal advice:** the legal notes are our reading of the sources.

## Sources

Every changeable rule (Shopify platform and terms, UK marketing law, WhatsApp policy, green claims) is cited on `/how-it-works#sources` with the date it was read, 24 December 2026. The ICO pages were read from web.archive.org copies (14 Dec and 25 Oct 2026), because ico.org.uk blocks scripted reads.

## Sample data

Pebble & Plinth (North Laine, Brighton), its products, stock figures and customers are fictional. Contact details use reserved fiction ranges: `example.com` addresses and Ofcom's drama numbers (07700 900xxx). The shop name was checked against the web and Companies House. There is no separate sample business website: the demo is the product's own site, so it is indexed.

## Testing

```bash
pnpm test:unit                 # node:test via tsx
pnpm build && pnpm test:e2e    # Playwright, desktop 1440 and Pixel 7 at 360px
BASE_URL=https://tillroll-shop-autopilot.vercel.app pnpm test:e2e
```

- **Unit:** 42 tests.
  - The engine: claims, template drafts, diff, CSV, sync rules, low stock, the reminder planner and UK time.
  - The Claude adapter with a fake client: strict tool, no forced tool_choice, low effort, fallback, re-prompt and refusal.
  - Shopify ID tokens (good, expired, early, wrong app, wrong issuer, unsigned, wrong secret), token exchange, mapping and stale writes.
  - The webhook processor (every branch), Sheets RS256 signing, the Resend and WhatsApp request bodies, and every API route.
- **Playwright:** pages, 404, robots and sitemap; axe (WCAG 2.2 AA) on every page and on the review, plan, preview and webhook-result states; and the full flows for drafts and approval, sync with decisions, CSV upload, reminders and webhooks.
  - Local: 59 passed, 1 skipped (the touch-size test runs on mobile only).
  - Live (https://tillroll-shop-autopilot.vercel.app, 24 Dec 2026): 59 passed, 1 skipped.
- **Lighthouse (mobile, live, 24 Dec 2026):** performance / accessibility / best practices / SEO.

  | Page | Scores |
  |---|---|
  | Home | 98 / 100 / 100 / 100 |
  | Descriptions | 94–96 / 100 / 100 / 100 |
  | Stock sync | 98 / 100 / 100 / 100 |
  | Basket reminders | 92–93 / 100 / 100 / 100 |
  | Webhooks | 99 / 100 / 100 / 100 |
  | How it works | 100 / 100 / 100 / 100 |

  Most of the blocking time is Shopify's Polaris script (about 175 KB compressed) parsing and upgrading its elements. The reminders page has the most elements, so it scores lowest.
