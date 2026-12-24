import { timingSafeEqual } from "node:crypto"

/** In memory, per server instance: enough to stop a public demo being hammered. */
const hits = new Map<string, number[]>()

export function overLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  list.push(now)
  hits.set(key, list)
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k)
  return list.length > max
}

export function resetLimits() {
  hits.clear()
}

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local"

export const HOUR = 3_600_000
export const DAY = 24 * HOUR
export const LIMITS = { describe: [120, HOUR], claude: [30, DAY], publish: [240, HOUR], sync: [120, HOUR], recovery: [240, HOUR], webhook: [600, HOUR], webhookDemo: [120, HOUR], admin: [30, HOUR] } as const

/** Seconds until enough counted requests leave the window for the next one to pass. */
function retryAfterSeconds(key: string, max: number, windowMs: number): number {
  const list = hits.get(key) ?? []
  const oldest = list[Math.max(0, list.length - max)] ?? Date.now()
  return Math.max(1, Math.ceil((oldest + windowMs - Date.now()) / 1000))
}

export function limited(req: Request, name: keyof typeof LIMITS, cost = 1): Response | null {
  const [max, win] = LIMITS[name]
  const key = `${name}:${clientIp(req)}`
  for (let i = 0; i < cost - 1; i++) overLimit(key, max, win)
  if (!overLimit(key, max, win)) return null
  return json({ error: "Too many requests from this address. Try again later." }, 429, { "retry-after": String(retryAfterSeconds(key, max, win)) })
}

export async function readBody(req: Request, maxBytes = 256_000): Promise<string | Response> {
  const text = await req.text()
  if (text.length > maxBytes) return json({ error: `Request too large (limit ${Math.round(maxBytes / 1000)} KB).` }, 413)
  return text
}

/** The real Shopify, email and WhatsApp paths need TILLROLL_ADMIN_TOKEN as a bearer token. */
export function isAdmin(req: Request): boolean {
  const want = process.env.TILLROLL_ADMIN_TOKEN ?? ""
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")
  if (want.length < 16 || got.length !== want.length) return false
  return timingSafeEqual(Buffer.from(got), Buffer.from(want))
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } })
}
