"use client"

import { useState } from "react"
import { SHOP } from "@/content/shop"
import { usePolarisReady } from "@/lib/polaris"

type Topic = "customers/data_request" | "customers/redact" | "shop/redact" | "app/uninstalled"
const SAMPLES: Record<Topic, object> = {
  "customers/data_request": { shop_id: 954889, shop_domain: SHOP.myshopify, orders_requested: [299938, 280263], customer: { id: 191167, email: "rohan.mistry@example.com", phone: "+447700900123" }, data_request: { id: 9999 } },
  "customers/redact": { shop_id: 954889, shop_domain: SHOP.myshopify, customer: { id: 191168, email: "isla.brennan@example.com", phone: "+447700900789" }, orders_to_redact: [299940] },
  "shop/redact": { shop_id: 954889, shop_domain: SHOP.myshopify },
  "app/uninstalled": { id: 954889, name: SHOP.name, myshopify_domain: SHOP.myshopify },
}
const pretty = (t: Topic) => JSON.stringify(SAMPLES[t], null, 2)

interface Outcome {
  status: number
  body: { ok: boolean; error?: string; topic?: string; duplicate?: boolean; summary?: string; result?: { report?: unknown; deleted?: unknown } }
}
interface Result {
  request: { headers: Record<string, string>; body: string; tampered: boolean }
  outcome: Outcome
  replay: Outcome | null
  held: { before: { checkouts: number; messages: number }; after: { checkouts: number; messages: number } }
}

function OutcomeView({ o, label }: { o: Outcome; label: string }) {
  return (
    <s-stack gap="small-200">
      <s-stack direction="inline" gap="small-200" alignItems="center">
        <s-text type="strong">{label}</s-text>
        <s-badge tone={o.status === 200 ? "success" : "critical"}>{`HTTP ${o.status}`}</s-badge>
        {o.body.duplicate ? <s-badge tone="info">Duplicate ignored</s-badge> : null}
      </s-stack>
      <s-paragraph>{o.body.summary ?? o.body.error ?? ""}</s-paragraph>
    </s-stack>
  )
}

export function WebhookTester() {
  const [topic, setTopic] = useState<Topic>("customers/data_request")
  const [payload, setPayload] = useState(pretty("customers/data_request"))
  const [tamper, setTamper] = useState(false)
  const [replay, setReplay] = useState(false)
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<Result | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const polaris = usePolarisReady()

  async function send() {
    setBusy(true)
    setErr(null)
    try {
      const r = await fetch("/api/webhooks/demo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic, payload, tamper, replay }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? `The server said ${r.status}.`)
      setRes(j)
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Request failed.")
    } finally {
      setBusy(false)
    }
  }

  if (!polaris) return <div style={{ minHeight: "40rem" }} />
  return (
    <s-section heading="Try the webhook handler (sandbox)">
      <s-stack gap="base">
        <s-paragraph>
          The server signs this body with a throwaway key the way Shopify signs a delivery, then passes it to the same handler the real endpoint uses, against a
          fresh copy of the sandbox shop&apos;s data. Nothing is kept between tries.
        </s-paragraph>
        <s-select
          label="Topic"
          value={topic}
          onChange={(e) => {
            const t = e.currentTarget.value as Topic
            setTopic(t)
            setPayload(pretty(t))
            setRes(null)
          }}
        >
          <s-option value="customers/data_request">customers/data_request (mandatory)</s-option>
          <s-option value="customers/redact">customers/redact (mandatory)</s-option>
          <s-option value="shop/redact">shop/redact (mandatory)</s-option>
          <s-option value="app/uninstalled">app/uninstalled</s-option>
        </s-select>
        <s-text-area label="Body (JSON, as Shopify sends it)" rows={9} value={payload} onInput={(e) => setPayload(e.currentTarget.value)} />
        <s-checkbox label="Change the body after it is signed (a tampered delivery)" checked={tamper || undefined} onChange={(e) => setTamper(e.currentTarget.checked)} />
        <s-checkbox label="Deliver it twice with the same X-Shopify-Webhook-Id (a retry)" checked={replay || undefined} onChange={(e) => setReplay(e.currentTarget.checked)} />
        <s-stack direction="inline" gap="small-200">
          <s-button variant="primary" onClick={send} loading={busy || undefined} disabled={busy || undefined}>
            Sign and deliver (sandbox)
          </s-button>
        </s-stack>
        {err ? <s-banner tone="critical" heading="That didn't work">{err}</s-banner> : null}
        {res ? (
          <s-stack gap="base">
            <s-banner tone={res.outcome.status === 200 ? "success" : "critical"} heading={res.outcome.status === 200 ? "Accepted" : "Rejected with 401, as Shopify requires"}>
              {res.outcome.status === 200 ? "The HMAC matched the raw body, so the handler ran." : "The HMAC no longer matches the body, so the handler refused it before reading the JSON."}
            </s-banner>
            <OutcomeView o={res.outcome} label="First delivery" />
            {res.replay ? <OutcomeView o={res.replay} label="Second delivery (same webhook id)" /> : null}
            <s-paragraph>{`Held for the sandbox shop: ${res.held.before.checkouts} checkouts and ${res.held.before.messages} sent-message records before, ${res.held.after.checkouts} and ${res.held.after.messages} after.`}</s-paragraph>
            {res.outcome.body.result?.report ? (
              <s-stack gap="small-200">
                <s-heading>Report for the merchant to send on</s-heading>
                <pre className="codeblock" tabIndex={0} aria-label="Data request report">
                  {JSON.stringify(res.outcome.body.result.report, null, 2)}
                </pre>
              </s-stack>
            ) : null}
            <s-stack gap="small-200">
              <s-heading>What was delivered</s-heading>
              <pre className="codeblock" tabIndex={0} aria-label="Request headers and body">
                {Object.entries(res.request.headers).map(([k, v]) => `${k}: ${v}`).join("\n") + "\n\n" + res.request.body}
              </pre>
            </s-stack>
          </s-stack>
        ) : null}
      </s-stack>
    </s-section>
  )
}
