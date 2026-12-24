"use client"

import { useSyncExternalStore } from "react"
import { SENT_BEFORE } from "@/content/checkouts"
import { BASELINE, LAST_SYNC, SHOPIFY, STALL_CSV } from "@/content/stock"
import type { SentLog } from "@/engine/recovery"
import type { ClaimFlag, Proposal } from "@/engine/types"

/**
 * The sandbox shop's state, kept in this browser only (localStorage). Nothing here reaches Shopify, an inbox or a
 * phone: publishing, syncing and sending are recorded as sandbox actions and labelled as such.
 */
const KEY = "tillroll:sandbox:v1"

export interface Draft {
  proposal: Proposal
  flags: ClaimFlag[]
  /** The reviewer's edited prose and bullets, if they changed the draft. */
  edited?: { paragraphs: string[]; bullets: string[] }
  status: "review" | "approved" | "rejected"
  decidedAt?: number
  approvedBy?: string
}

export interface SandboxState {
  drafts: Record<string, Draft>
  /** Descriptions "published" to the sandbox catalogue, by product id (plain text). */
  published: Record<string, { text: string; html: string; at: number; source: Proposal["source"]; approvedBy: string }>
  stock: { base: Record<string, number>; shopify: Record<string, number>; channelCsv: string; lastSync: string; syncs: number }
  decisions: Record<string, number>
  log: SentLog[]
  /** Minutes the demo clock has been moved on from the start (Sat 13 Mar 2027, 10:00 am). */
  skipMin: number
}

function fresh(): SandboxState {
  return {
    drafts: {},
    published: {},
    stock: { base: { ...BASELINE }, shopify: { ...SHOPIFY }, channelCsv: STALL_CSV, lastSync: LAST_SYNC, syncs: 0 },
    decisions: {},
    log: [...SENT_BEFORE],
    skipMin: 0,
  }
}

let state: SandboxState | null = null
const listeners = new Set<() => void>()

function load(): SandboxState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as SandboxState
      if (s && s.stock && s.drafts && Array.isArray(s.log)) return s
    }
  } catch {}
  return fresh()
}

function snapshot(): SandboxState {
  if (state === null) state = load()
  return state
}

export function update(fn: (s: SandboxState) => SandboxState) {
  state = fn(snapshot())
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {}
  for (const l of listeners) l()
}

export function resetSandbox() {
  update(() => fresh())
}

function subscribe(l: () => void) {
  listeners.add(l)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      state = load()
      l()
    }
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener("storage", onStorage)
  }
}

/** null while prerendering; the sandbox lives in the browser. */
export function useSandbox(): SandboxState | null {
  return useSyncExternalStore(subscribe, snapshot, () => null)
}
