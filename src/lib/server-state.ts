import { memoryStore } from "./webhooks"

/**
 * Server-side state for the real path, in memory per instance. A real install swaps these for a database; until then a
 * restart forgets the sync baseline (the next sync then treats every disagreement as one to review) and the send log.
 */
export const syncBases = new Map<string, Record<string, number>>()
export const held = memoryStore()
export const seenWebhooks = new Set<string>()
