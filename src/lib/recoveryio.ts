import { z } from "zod"
import { CATALOGUE } from "@/content/catalogue"
import { CHECKOUTS, DEMO_NOW, SENT_BEFORE } from "@/content/checkouts"
import { DEFAULT_RECOVERY, emailFor, planRecovery, whatsappFor, type SentLog } from "@/engine/recovery"
import type { Checkout, PlannedMessage, Product } from "@/engine/types"

const ids = new Set(CHECKOUTS.map((c) => c.id))
const steps = new Set(DEFAULT_RECOVERY.steps.map((s) => s.id))
export const WEEK = 7 * 24 * 3600_000

export const RecoveryBody = z.object({
  now: z.number().int().min(DEMO_NOW).max(DEMO_NOW + WEEK).default(DEMO_NOW),
  log: z
    .array(z.object({ checkoutId: z.string().max(40), step: z.string().max(20), channel: z.enum(["email", "whatsapp"]), at: z.string().datetime(), sandbox: z.literal(true) }))
    .max(200)
    .default(SENT_BEFORE as never),
})

export interface PlanRow {
  checkout: Checkout
  messages: PlannedMessage[]
}

export function planAll(checkouts: Checkout[], now: number, log: SentLog[]): PlanRow[] {
  return checkouts.map((checkout) => ({ checkout, messages: planRecovery(checkout, now, log) }))
}

/** The sandbox plan. Log entries for unknown checkouts or steps are dropped. */
export function sandboxRecovery(now: number, log: SentLog[]) {
  const clean = log.filter((l) => ids.has(l.checkoutId) && steps.has(l.step))
  return planAll(CHECKOUTS, now, clean)
}

export function previewFor(co: Checkout, m: PlannedMessage, products: Product[] = CATALOGUE) {
  return m.channel === "email" ? { channel: "email" as const, email: emailFor(co, m.step, products) } : { channel: "whatsapp" as const, whatsapp: whatsappFor(co, products) }
}
