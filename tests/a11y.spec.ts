import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"
import { ready } from "./helpers"

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([])
}

for (const path of ["/", "/descriptions", "/stock", "/recovery", "/webhooks", "/how-it-works", "/no-such-page"]) {
  test(`axe: ${path}`, async ({ page }) => {
    await ready(page, path)
    await axe(page)
  })
}

test("axe: description review with a draft", async ({ page }) => {
  await ready(page, "/descriptions")
  await page.getByRole("button", { name: "Review Stoneware serving bowl" }).click()
  await page.getByRole("button", { name: "Write a draft for this product" }).click()
  await expect(page.getByText("What changes", { exact: true })).toBeVisible()
  await axe(page)
})

test("axe: stock plan", async ({ page }) => {
  await ready(page, "/stock")
  await page.getByRole("button", { name: "Plan the sync" }).click()
  await expect(page.getByText("Needs you: 3")).toBeVisible()
  await axe(page)
})

test("axe: reminder preview open", async ({ page }) => {
  await ready(page, "/recovery")
  await page.getByRole("button", { name: /Preview Email: you left something behind for Amelia Hart/ }).click()
  await expect(page.getByText("Subject: You left something in your basket")).toBeVisible()
  await page.waitForTimeout(500)
  await axe(page)
})

test("axe: webhook result", async ({ page }) => {
  await ready(page, "/webhooks")
  await page.getByRole("button", { name: "Sign and deliver (sandbox)" }).click()
  await expect(page.getByText("Report for the merchant to send on")).toBeVisible()
  await axe(page)
})
