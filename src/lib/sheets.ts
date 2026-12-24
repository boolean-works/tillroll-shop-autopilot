import { createSign } from "node:crypto"
import type { StockRow } from "@/engine/types"

/**
 * Google Sheets as the second stock channel (unverified: needs a Google Cloud service account, and the sheet shared
 * with its email). Off unless GOOGLE_SERVICE_ACCOUNT_JSON and TILLROLL_SHEET_ID are set. Columns: SKU, quantity.
 */
type Fetch = typeof fetch
export const TOKEN_URL = "https://oauth2.googleapis.com/token"
export const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets"
const SCOPE = "https://www.googleapis.com/auth/spreadsheets"

export const sheetsEnabled = () => Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON && process.env.TILLROLL_SHEET_ID)
const range = () => process.env.TILLROLL_SHEET_RANGE || "Stock!A:B"

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url")

/** A signed service-account assertion (RS256), exchanged for a one-hour access token. */
export function assertion(sa: { client_email: string; private_key: string }, now = Math.floor(Date.now() / 1000)): string {
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))
  const body = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }))
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(sa.private_key)
  return `${head}.${body}.${b64url(sig)}`
}

async function token(f: Fetch): Promise<string> {
  const sa = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? "{}")
  const res = await f(TOKEN_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: assertion(sa) }) })
  if (!res.ok) throw new Error(`Google token request failed (${res.status})`)
  return ((await res.json()) as { access_token: string }).access_token
}

export async function readSheet(f: Fetch = fetch): Promise<string[][]> {
  const t = await token(f)
  const res = await f(`${SHEETS}/${encodeURIComponent(process.env.TILLROLL_SHEET_ID ?? "")}/values/${encodeURIComponent(range())}`, { headers: { authorization: `Bearer ${t}` } })
  if (!res.ok) throw new Error(`Sheets read failed (${res.status})`)
  return ((await res.json()) as { values?: string[][] }).values ?? []
}

/** Writes the synced quantities back, SKU and quantity only, as plain values (never formulas). */
export async function writeSheet(rows: StockRow[], f: Fetch = fetch): Promise<number> {
  const t = await token(f)
  const values = [["SKU", "Quantity"], ...rows.map((r) => [r.sku, String(r.qty)])]
  const res = await f(`${SHEETS}/${encodeURIComponent(process.env.TILLROLL_SHEET_ID ?? "")}/values/${encodeURIComponent(range())}?valueInputOption=RAW`, {
    method: "PUT",
    headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
    body: JSON.stringify({ range: range(), majorDimension: "ROWS", values }),
  })
  if (!res.ok) throw new Error(`Sheets write failed (${res.status})`)
  return rows.length
}
