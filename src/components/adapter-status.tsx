"use client"

import { useStatus, type Status } from "@/lib/use-status"

/** On or off on this deployment, read from /api/status (never a secret). */
export function AdapterStatus({ k }: { k: keyof Status }) {
  const s = useStatus()
  if (!s) return <s-text color="subdued">Checking…</s-text>
  return s[k] ? <s-badge tone="success">On here</s-badge> : <s-badge tone="neutral">Off here</s-badge>
}
