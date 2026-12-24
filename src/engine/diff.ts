/** Word-level diff (longest common subsequence) for the description review screen. */
export interface DiffOp {
  type: "same" | "add" | "del"
  text: string
}

export function tokens(s: string): string[] {
  return s.match(/\s+|[A-Za-z0-9À-ž'’-]+|[^\sA-Za-z0-9À-ž'’-]/g) ?? []
}

export function diffWords(before: string, after: string): DiffOp[] {
  const a = tokens(before)
  const b = tokens(after)
  const n = a.length
  const m = b.length
  // lcs[i][j] = LCS length of a[i..] and b[j..]
  const lcs: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const out: DiffOp[] = []
  const push = (type: DiffOp["type"], text: string) => {
    const last = out[out.length - 1]
    if (last && last.type === type) last.text += text
    else out.push({ type, text })
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push("same", a[i])
      i++
      j++
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) push("del", a[i++])
    else push("add", b[j++])
  }
  while (i < n) push("del", a[i++])
  while (j < m) push("add", b[j++])
  return out
}

/** Share of the new text that is new, 0 to 1. */
export function changeRatio(ops: DiffOp[]): number {
  const words = (s: string) => (s.match(/[A-Za-z0-9]+/g) ?? []).length
  const added = ops.filter((o) => o.type === "add").reduce((n, o) => n + words(o.text), 0)
  const total = ops.filter((o) => o.type !== "del").reduce((n, o) => n + words(o.text), 0)
  return total ? added / total : 0
}

/**
 * For reading: a short unchanged island (up to two short words, no line break) between two changes is folded into the
 * change, and each run of changes becomes one removal then one addition, so the diff reads in phrases, not confetti.
 */
export function readable(ops: DiffOp[]): DiffOp[] {
  const spread: DiffOp[] = []
  ops.forEach((o, i) => {
    const between = i > 0 && i < ops.length - 1 && ops[i - 1].type !== "same" && ops[i + 1].type !== "same"
    const short = (o.text.match(/[A-Za-z0-9]+/g) ?? []).length <= 2 && o.text.length <= 14 && !o.text.includes("\n")
    if (o.type === "same" && between && short) spread.push({ type: "del", text: o.text }, { type: "add", text: o.text })
    else spread.push({ ...o })
  })
  const out: DiffOp[] = []
  let del = ""
  let add = ""
  const flush = () => {
    if (del) out.push({ type: "del", text: del })
    if (add) out.push({ type: "add", text: add })
    del = ""
    add = ""
  }
  for (const o of spread) {
    if (o.type === "same") {
      flush()
      out.push(o)
    } else if (o.type === "del") del += o.text
    else add += o.text
  }
  flush()
  return out
}
