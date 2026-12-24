import type { EmailPreview } from "@/engine/recovery"

/**
 * Recovery email through Resend (unverified: needs a Resend account and a verified sending domain). Off unless
 * RESEND_API_KEY and TILLROLL_EMAIL_FROM are set, and only reachable with the admin token. The public demo never
 * calls it.
 */
type Fetch = typeof fetch
export const RESEND = "https://api.resend.com/emails"
export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY && process.env.TILLROLL_EMAIL_FROM)

export async function sendEmail(msg: EmailPreview, idempotencyKey: string, f: Fetch = fetch): Promise<{ id: string }> {
  const res = await f(RESEND, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": idempotencyKey },
    body: JSON.stringify({ from: process.env.TILLROLL_EMAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text }),
  })
  if (!res.ok) throw new Error(`Email send failed (${res.status})`)
  return (await res.json()) as { id: string }
}
