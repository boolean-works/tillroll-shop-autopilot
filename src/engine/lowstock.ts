import type { Product } from "./types"

export interface LowStock {
  sku: string
  title: string
  qty: number
  threshold: number
  daysOfCover: number | null
  level: "out" | "low" | "watch"
  why: string
}

/**
 * Low-stock alerts. "Out" at zero; "low" at or under the product's threshold (or the shop default); "watch" when the
 * last 28 days' sales say it runs out before a restock could arrive (lead time).
 */
export function lowStock(products: Product[], qty: Record<string, number>, defaults: { threshold: number; leadTimeDays: number }): LowStock[] {
  const out: LowStock[] = []
  for (const p of products) {
    const q = qty[p.sku]
    if (q === undefined) continue
    const threshold = p.lowStockAt ?? defaults.threshold
    const perDay = p.sold28 / 28
    const daysOfCover = perDay > 0 ? Math.floor(q / perDay) : null
    if (q <= 0) out.push({ sku: p.sku, title: p.title, qty: q, threshold, daysOfCover: 0, level: "out", why: "Out of stock." })
    else if (q <= threshold) out.push({ sku: p.sku, title: p.title, qty: q, threshold, daysOfCover, level: "low", why: `${q} left, at or under the alert level of ${threshold}.` })
    else if (daysOfCover !== null && daysOfCover < defaults.leadTimeDays)
      out.push({ sku: p.sku, title: p.title, qty: q, threshold, daysOfCover, level: "watch", why: `${q} left selling about ${perDay.toFixed(1)} a day: roughly ${daysOfCover} days, under the ${defaults.leadTimeDays}-day restock time.` })
  }
  const rank = { out: 0, low: 1, watch: 2 }
  return out.sort((a, b) => rank[a.level] - rank[b.level] || (a.daysOfCover ?? 999) - (b.daysOfCover ?? 999))
}
