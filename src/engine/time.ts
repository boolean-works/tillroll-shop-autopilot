/** UK time (Europe/London: GMT in winter, BST in summer) without a date library. */
const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })

export interface LondonParts {
  y: number
  m: number
  d: number
  h: number
  min: number
}

export function london(ms: number): LondonParts {
  const parts = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]))
  return { y: +parts.year, m: +parts.month, d: +parts.day, h: +parts.hour, min: +parts.minute }
}

/** The UTC instant for a London wall-clock time. In the spring gap (01:00-02:00) it lands an hour later. */
export function fromLondon(y: number, m: number, d: number, h: number, min = 0): number {
  const want = Date.UTC(y, m - 1, d, h, min)
  let guess = want
  for (let i = 0; i < 3; i++) {
    const p = london(guess)
    const got = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min)
    if (got === want) return guess
    guess += want - got
  }
  return guess
}

/** If `ms` falls in quiet hours (from `startH` to `endH`, London time), the next `endH`:00. Otherwise `ms`. */
export function outsideQuietHours(ms: number, startH = 21, endH = 8): number {
  const p = london(ms)
  if (p.h >= startH) {
    const next = fromLondon(p.y, p.m, p.d, 12) + 24 * 3600_000
    const q = london(next)
    return fromLondon(q.y, q.m, q.d, endH)
  }
  if (p.h < endH) return fromLondon(p.y, p.m, p.d, endH)
  return ms
}

export function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "numeric", minute: "2-digit", hour12: true }).replace(" ", "\u202f")
}

export function dayTime(ms: number): string {
  return new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })
}

export function ago(ms: number, now: number): string {
  const m = Math.round((now - ms) / 60_000)
  if (m < 1) return "just now"
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h} h ago`
  return `${Math.floor(h / 24)} days ago`
}
