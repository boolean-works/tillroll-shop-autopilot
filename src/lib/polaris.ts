"use client"

import { useSyncExternalStore } from "react"

/**
 * True once Shopify's Polaris script has defined its elements (or after 6 s, so the plain fallback shows). Parts of the
 * page that React builds in the browser wait for this: an element created before Polaris defines it gets properties
 * set on the bare element, and Polaris's upgrade then throws.
 */
let ready = false
const listeners = new Set<() => void>()
let started = false

function start() {
  if (started || typeof window === "undefined") return
  started = true
  const done = () => {
    if (ready) return
    ready = true
    for (const l of listeners) l()
  }
  if (customElements.get("s-text-area") && customElements.get("s-section")) return done()
  Promise.all([customElements.whenDefined("s-section"), customElements.whenDefined("s-text-area")]).then(done)
  setTimeout(done, 6000)
}

function subscribe(l: () => void) {
  listeners.add(l)
  start()
  return () => listeners.delete(l)
}

export function usePolarisReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => {
      start()
      return ready
    },
    () => false,
  )
}
