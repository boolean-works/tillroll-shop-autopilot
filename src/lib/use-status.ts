"use client"

import { useEffect, useState } from "react"

export interface Status {
  claude: boolean
  model: string | null
  shopify: boolean
  shopifyApiVersion: string
  adminToken: boolean
  sheets: boolean
  email: boolean
  whatsapp: boolean
}

/** What the server has switched on, read once per page. */
export function useStatus(): Status | null {
  const [s, setS] = useState<Status | null>(null)
  useEffect(() => {
    let live = true
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && setS(j))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  return s
}
