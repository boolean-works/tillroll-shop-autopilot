import type { Page } from "@playwright/test"

/** Waits until Shopify's Polaris script has defined its elements, so they are visible and interactive. */
export async function ready(page: Page, path: string) {
  await page.goto(path)
  await page.evaluate(() => Promise.all([customElements.whenDefined("s-section"), customElements.whenDefined("s-button")]))
  await page.waitForTimeout(300)
}
