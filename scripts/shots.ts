/**
 * Screenshots and cover images, from a running site. Take them from the live site so the frames show its address.
 *   BASE_URL=https://tillroll-shop-autopilot.vercel.app pnpm shots
 *   pnpm shots compose     (re-compose covers from existing screenshots)
 */
import { chromium, type Browser, type BrowserContextOptions, type Page } from "@playwright/test"
import { copyFile, mkdir } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3997"
const HOST = "tillroll-shop-autopilot.vercel.app"
const ROOT = process.cwd()
const OUT = path.join(ROOT, "screenshots")
const UPWORK = path.join(ROOT, "upwork")

async function go(page: Page, url: string) {
  await page.goto(BASE + url, { waitUntil: "domcontentloaded" })
  await page.waitForLoadState("networkidle").catch(() => {})
  await page.evaluate(() => Promise.all([customElements.whenDefined("s-section"), customElements.whenDefined("s-button"), document.fonts.ready]))
  await page.addStyleTag({ content: "nextjs-portal{display:none!important} *{caret-color:transparent!important}" })
  await page.waitForTimeout(700)
}
const shot = async (page: Page, name: string) => {
  await page.mouse.move(0, 0)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(OUT, `${name}.png`) })
  console.log("  ✓", name)
}
/** Polaris hosts are display: contents (no box of their own), so measure what they render with a Range. */
const top = (el: Element) => {
  const r = document.createRange()
  r.selectNodeContents(el)
  const box = r.getBoundingClientRect()
  return (box.height ? box.top : el.getBoundingClientRect().top) + window.scrollY
}
async function scrollToText(page: Page, text: string, offset = 90) {
  await page.getByText(text, { exact: true }).first().evaluate((el, [o, f]) => window.scrollTo(0, new Function("el", `return (${f})(el)`)(el) - (o as number)), [offset, top.toString()] as const)
  await page.waitForTimeout(400)
}
async function scrollToId(page: Page, id: string, offset = 80) {
  await page.locator(`#${id}`).evaluate((el, o) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - o), offset)
  await page.waitForTimeout(400)
}

async function draft(page: Page, product: string) {
  await page.getByRole("button", { name: `Review ${product}` }).click()
  await page.waitForTimeout(500)
  const write = page.getByRole("button", { name: "Write a draft for this product" })
  if (await write.isVisible()) await write.click()
  await page.getByText("What changes", { exact: true }).waitFor()
  await page.waitForTimeout(1500) // let the review panel's own smooth scroll finish
}

async function desktop(browser: Browser) {
  console.log("desktop")
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" })
  const page = await ctx.newPage()
  await go(page, "/")
  await shot(page, "desktop-home")
  await go(page, "/descriptions")
  await page.getByRole("button", { name: "Select the 12 that need work" }).click()
  await page.getByRole("button", { name: "Write 12 drafts" }).click()
  await page.getByText(/12 drafts ready to review/).waitFor()
  await scrollToText(page, "Write drafts", 90)
  await shot(page, "desktop-catalogue")
  await draft(page, "Stoneware serving bowl")
  await scrollToText(page, "What changes", 90)
  await shot(page, "desktop-review")
  const box = page.getByLabel("Description (blank line between paragraphs)")
  await box.fill(`${await box.inputValue()} Eco-friendly and handmade in Italy, it's the perfect gift!`)
  await page.getByText("Fix these before approving").waitFor()
  await page.locator('s-banner[heading="Fix these before approving"]').evaluate((el, f) => window.scrollTo(0, new Function("el", `return (${f})(el)`)(el) - 330), top.toString())
  await page.waitForTimeout(400)
  await shot(page, "desktop-flagged")
  await go(page, "/stock")
  await page.getByRole("button", { name: "Plan the sync" }).click()
  await page.getByText("Needs you: 3").waitFor()
  await page.getByRole("button", { name: /Use the suggestion \(0\) for Rattan pendant shade/ }).click()
  await scrollToText(page, "Needs you (3)", 200)
  await shot(page, "desktop-stock")
  await go(page, "/recovery")
  await scrollToText(page, "Demo clock", 90)
  await shot(page, "desktop-recovery")
  await scrollToText(page, "Rohan Mistry", 120)
  await page.getByRole("button", { name: /Preview WhatsApp: basket reminder template for Rohan Mistry/ }).click()
  await page.getByText(/Template basket_reminder/).waitFor()
  await page.waitForTimeout(600)
  await shot(page, "desktop-whatsapp")
  await go(page, "/webhooks")
  await page.getByLabel("Change the body after it is signed (a tampered delivery)").check()
  await page.getByRole("button", { name: "Sign and deliver (sandbox)" }).click()
  await page.getByText("Rejected with 401, as Shopify requires").waitFor()
  await scrollToText(page, "Try the webhook handler (sandbox)", 90)
  await page.evaluate(() => window.scrollBy(0, 420))
  await page.waitForTimeout(300)
  await shot(page, "desktop-webhooks")
  await go(page, "/how-it-works")
  await scrollToId(page, "measured")
  await shot(page, "desktop-how")
  await scrollToId(page, "adapters")
  await shot(page, "desktop-adapters")
  await ctx.close()
}

const phoneCtx: BrowserContextOptions = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  reducedMotion: "reduce",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
}

async function mobile(browser: Browser) {
  console.log("mobile")
  const ctx = await browser.newContext(phoneCtx)
  const page = await ctx.newPage()
  await go(page, "/")
  await shot(page, "mobile-home")
  await go(page, "/descriptions")
  await draft(page, "Stoneware serving bowl")
  await scrollToText(page, "What changes", 80)
  await shot(page, "mobile-review")
  await go(page, "/stock")
  await page.getByRole("button", { name: "Plan the sync" }).click()
  await page.getByText("Needs you: 3").waitFor()
  await scrollToText(page, "Needs you (3)", 80)
  await shot(page, "mobile-stock")
  await go(page, "/recovery")
  await scrollToText(page, "Rohan Mistry", 80)
  await shot(page, "mobile-recovery")
  await ctx.close()
}

async function compose(browser: Browser) {
  console.log("compose")
  const html = pathToFileURL(path.join(ROOT, "scripts", "cover.html")).href
  const frame = (shot: string, code: string, title: string, sub: string, out: string, url: string) => ({
    mode: "frame",
    out: path.join(UPWORK, out),
    w: 1600,
    h: 1200,
    q: { shot, code, title, sub, url: `${HOST}${url}` },
  })
  const jobs: { mode: string; out: string; w: number; h: number; q?: Record<string, string> }[] = [
    { mode: "cover", out: path.join(OUT, "cover.png"), w: 1600, h: 1200 },
    { mode: "og", out: path.join(ROOT, "public", "og.png"), w: 1200, h: 630 },
    frame("desktop-review", "02", "Every draft compared word for word, and nothing goes live until you approve", "Descriptions drafted in the shop's voice from the product facts. Removed words struck through, new words underlined, the facts beside them, then edit, approve and publish as separate steps.", "02-review.png", "/descriptions"),
    frame("desktop-flagged", "03", "Claims the facts don't back are caught before they're published", "Eco-friendly, handmade, made in Italy, perfect, an exclamation mark: each flagged with the reason, and approval stays locked until it's fixed. The server checks again before publishing.", "03-claims.png", "/descriptions"),
    frame("desktop-stock", "04", "Stock synced with the market stall; oversells and typos wait for you", "Sales on one side copied, sales on both merged against the last agreed count. An oversell, a jump big enough to be a typo and a delivery entered twice are held for a decision.", "04-stock.png", "/stock"),
    frame("desktop-recovery", "05", "Basket reminders only to people who said yes", "Each channel checks the customer's consent in Shopify first. Quiet hours from 9 pm to 8 am, one message a day, and a stop at 72 hours or when the order is placed.", "05-reminders.png", "/recovery"),
    {
      mode: "phones",
      out: path.join(UPWORK, "06-mobile.png"),
      w: 1600,
      h: 1200,
      q: { shots: "mobile-review,mobile-stock,mobile-recovery", code: "06", title: "The shop owner can run it from a phone", sub: "Review a draft, decide a stock conflict and check who gets a reminder at 390px, with Shopify's Polaris controls sized for touch." },
    },
    frame("desktop-webhooks", "07", "Signed webhooks, and customer data requests handled", "Every delivery's HMAC is checked against the raw body before anything is read; a tampered one gets 401. The three privacy webhooks Shopify requires are handled, and retries are ignored.", "07-webhooks.png", "/webhooks"),
    frame("desktop-how", "08", "Measured on the sandbox shop, and it says so", "11 unbacked claims found in today's copy, 24 of 24 template drafts passing every check, 20 SKUs synced by the rules with 3 held, 9 reminders blocked for missing consent.", "08-measured.png", "/how-it-works"),
  ]
  for (const job of jobs) {
    const ctx = await browser.newContext({ viewport: { width: job.w, height: job.h }, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.goto(`${html}?${new URLSearchParams({ mode: job.mode, ...(job.q ?? {}) })}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(() => [...document.images].every((i) => i.complete))
    await page.waitForTimeout(500)
    await page.screenshot({ path: job.out })
    await ctx.close()
    console.log("  ✓", path.relative(ROOT, job.out))
  }
  await copyFile(path.join(OUT, "cover.png"), path.join(UPWORK, "01-cover.png"))
}

async function main() {
  const only = process.argv[2]
  await mkdir(OUT, { recursive: true })
  await mkdir(UPWORK, { recursive: true })
  const browser = await chromium.launch()
  if (!only || only === "screens") {
    await desktop(browser)
    await mobile(browser)
  }
  if (!only || only === "compose") await compose(browser)
  await browser.close()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
