import type { StockRow } from "./types"

/** RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF, optional BOM. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, "")
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let quoted = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"' && field === "") quoted = true
    else if (c === ",") {
      row.push(field)
      field = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++
      row.push(field)
      rows.push(row)
      row = []
      field = ""
    } else field += c
  }
  if (field !== "" || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""))
}

export interface StockCsv {
  rows: StockRow[]
  errors: { line: number; message: string }[]
}

const SKU_HEADERS = ["sku", "variant sku", "item sku", "code"]
const QTY_HEADERS = ["qty", "quantity", "stock", "available", "on hand", "on_hand", "inventory"]

/** A second channel's stock sheet: any CSV with a SKU column and a quantity column. Bad rows are reported, never guessed. */
export function parseStockCsv(text: string, maxRows = 5000): StockCsv {
  const errors: StockCsv["errors"] = []
  const table = parseCsv(text)
  if (!table.length) return { rows: [], errors: [{ line: 1, message: "The file is empty." }] }
  const header = table[0].map((h) => h.trim().toLowerCase())
  const si = header.findIndex((h) => SKU_HEADERS.includes(h))
  const qi = header.findIndex((h) => QTY_HEADERS.includes(h))
  if (si < 0 || qi < 0) return { rows: [], errors: [{ line: 1, message: `Need a SKU column and a quantity column. Found: ${table[0].join(", ") || "nothing"}.` }] }
  if (table.length - 1 > maxRows) return { rows: [], errors: [{ line: 1, message: `Too many rows (limit ${maxRows}).` }] }
  const seen = new Map<string, number>()
  const rows: StockRow[] = []
  const dupes = new Set<string>()
  table.slice(1).forEach((r, k) => {
    const line = k + 2
    const sku = (r[si] ?? "").trim()
    const raw = (r[qi] ?? "").trim()
    if (!sku) return errors.push({ line, message: "No SKU." })
    if (!/^-?\d+$/.test(raw)) return errors.push({ line, message: `${sku}: quantity "${raw}" isn't a whole number.` })
    const qty = Number(raw)
    if (qty < 0) return errors.push({ line, message: `${sku}: negative quantity (${qty}).` })
    if (seen.has(sku)) {
      dupes.add(sku)
      return errors.push({ line, message: `${sku}: appears twice (first on line ${seen.get(sku)}). Both rows ignored.` })
    }
    seen.set(sku, line)
    rows.push({ sku, qty })
  })
  return { rows: rows.filter((r) => !dupes.has(r.sku)), errors }
}

/** CSV out, with cells that a spreadsheet would run as a formula escaped. */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    let s = String(v)
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n"
}

/** The same sheet back with only the quantity column changed for the SKUs given; every other cell kept (formula-safe). */
export function rewriteStockCsv(text: string, qty: Record<string, number>): string {
  const table = parseCsv(text)
  if (!table.length) return ""
  const header = table[0].map((h) => h.trim().toLowerCase())
  const si = header.findIndex((h) => SKU_HEADERS.includes(h))
  const qi = header.findIndex((h) => QTY_HEADERS.includes(h))
  if (si < 0 || qi < 0) return toCsv(table)
  return toCsv(table.map((r, i) => (i > 0 && qty[(r[si] ?? "").trim()] !== undefined ? r.map((c, j) => (j === qi ? String(qty[(r[si] ?? "").trim()]) : c)) : r)))
}
