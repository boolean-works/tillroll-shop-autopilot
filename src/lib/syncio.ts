import { z } from "zod"
import { BASELINE, SHOPIFY, STALL_CSV } from "@/content/stock"
import { parseStockCsv, rewriteStockCsv, type StockCsv } from "@/engine/csv"
import { applyPlan, planSync } from "@/engine/stock"
import type { SyncAction } from "@/engine/types"

const Counts = z.record(z.string().min(1).max(64), z.number().int().min(0).max(1_000_000)).refine((r) => Object.keys(r).length <= 5000, "Too many SKUs.")
export const SyncBody = z.object({
  csv: z.string().max(200_000).default(STALL_CSV),
  shopify: Counts.optional(),
  base: Counts.optional(),
  decisions: z.record(z.string().max(64), z.number().int().min(0).max(1_000_000)).default({}),
})
export type SyncInput = z.infer<typeof SyncBody>

export interface SandboxPlan {
  csv: StockCsv
  plan: SyncAction[]
  counts: Record<SyncAction["kind"], number>
}

/** The sandbox plan: the browser's Shopify counts and baseline (or the starting ones) against the sheet it sent. */
export function sandboxPlan(input: SyncInput): SandboxPlan {
  const csv = parseStockCsv(input.csv)
  const channel = Object.fromEntries(csv.rows.map((r) => [r.sku, r.qty]))
  const plan = planSync(input.base ?? BASELINE, input.shopify ?? SHOPIFY, channel)
  const counts = { "in-sync": 0, "push-to-channel": 0, "push-to-shopify": 0, merge: 0, review: 0, unmatched: 0 } as Record<SyncAction["kind"], number>
  for (const a of plan) counts[a.kind]++
  return { csv, plan, counts }
}

export function sandboxApply(input: SyncInput) {
  const { csv, plan } = sandboxPlan(input)
  if (csv.errors.some((e) => e.line === 1)) return { error: csv.errors[0].message }
  const applied = applyPlan(plan, input.decisions)
  return { ...applied, csv: rewriteStockCsv(input.csv, applied.channel), plan }
}
