import { expect, test } from "@playwright/test"
import { ready } from "./helpers"

const PAGES = ["/", "/descriptions", "/stock", "/recovery", "/webhooks", "/how-it-works"]

for (const path of PAGES) {
  test(`${path} loads with its heading, footer and no horizontal scroll`, async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    await ready(page, path)
    await expect(page.locator("h1")).toHaveCount(1)
    await expect(page.getByText("Tillroll is a Boolean Works product")).toBeVisible()
    await expect(page.getByText("Business details shown are sample content.")).toBeVisible()
    const sw = await page.evaluate(() => document.documentElement.scrollWidth)
    const vw = page.viewportSize()!.width
    expect(sw).toBeLessThanOrEqual(vw)
    expect(errors).toEqual([])
  })
}

test("unknown pages get the 404 page", async ({ page }) => {
  const res = await page.goto("/no-such-page")
  expect(res?.status()).toBe(404)
  await expect(page.getByRole("heading", { name: "That page isn't on the roll" })).toBeVisible()
})

test("robots and sitemap", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text()
  expect(robots).toContain("Disallow: /api/")
  const sitemap = await (await request.get("/sitemap.xml")).text()
  for (const p of PAGES.slice(1)) expect(sitemap).toContain(p)
})

test("the home page numbers come from the sample run", async ({ page }) => {
  await ready(page, "/")
  await expect(page.getByText("Sample run · 24 Dec 2026")).toBeVisible()
  await expect(page.getByRole("link", { name: "How this was measured" })).toHaveAttribute("href", "/how-it-works#measured")
})
