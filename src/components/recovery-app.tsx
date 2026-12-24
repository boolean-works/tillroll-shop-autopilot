"use client"

import { useState } from "react"
import { CATALOGUE } from "@/content/catalogue"
import { CHECKOUTS, DEMO_NOW, SENT_BEFORE } from "@/content/checkouts"
import { formatGBP } from "@/content/shop"
import { DEFAULT_RECOVERY, WA_TEMPLATE, emailFor, planRecovery, whatsappFor } from "@/engine/recovery"
import { ago, dayTime } from "@/engine/time"
import type { Checkout, MarketingState, PlannedMessage } from "@/engine/types"
import { update, useSandbox } from "@/lib/demo"
import { usePolarisReady } from "@/lib/polaris"

const WEEK_MIN = 7 * 24 * 60
const STEP = Object.fromEntries(DEFAULT_RECOVERY.steps.map((s) => [s.id, s]))
const STATUS: Record<PlannedMessage["status"], { label: string; tone: "success" | "info" | "critical" | "neutral" | "caution" | "warning" }> = {
  due: { label: "Due now", tone: "warning" },
  scheduled: { label: "Scheduled", tone: "info" },
  sent: { label: "Sent (sandbox)", tone: "success" },
  blocked: { label: "Blocked: no consent", tone: "critical" },
  skipped: { label: "Not sent", tone: "neutral" },
}
const EMAIL: Record<MarketingState, { label: string; tone: "success" | "neutral" | "critical" | "caution" }> = {
  SUBSCRIBED: { label: "Email: subscribed", tone: "success" },
  NOT_SUBSCRIBED: { label: "Email: not subscribed", tone: "neutral" },
  UNSUBSCRIBED: { label: "Email: unsubscribed", tone: "critical" },
  PENDING: { label: "Email: confirmation pending", tone: "caution" },
  INVALID: { label: "Email: invalid address", tone: "critical" },
}
const title = (id: string) => CATALOGUE.find((p) => p.id === id)?.title ?? "Item"

type Preview = { co: Checkout; m: PlannedMessage } | null

export function RecoveryApp() {
  const s = useSandbox()
  const [preview, setPreview] = useState<Preview>(null)
  const [note, setNote] = useState<string | null>(null)
  const polaris = usePolarisReady()
  if (!s || !polaris) return <div className="wrap" style={{ minHeight: "60vh" }} />
  const now = DEMO_NOW + s.skipMin * 60_000
  const rows = CHECKOUTS.map((co) => ({ co, msgs: planRecovery(co, now, s.log) }))
  const due = rows.flatMap((r) => r.msgs.filter((m) => m.status === "due").slice(0, 1).map((m) => ({ co: r.co, m })))
  const counts = rows.flatMap((r) => r.msgs).reduce((acc, m) => ({ ...acc, [m.status]: (acc[m.status] ?? 0) + 1 }), {} as Record<string, number>)

  const move = (min: number) => {
    setNote(null)
    update((st) => ({ ...st, skipMin: Math.min(WEEK_MIN, Math.max(0, st.skipMin + min)) }))
  }
  const markSent = () => {
    const at = new Date(now).toISOString()
    update((st) => ({ ...st, log: [...st.log, ...due.map(({ m }) => ({ checkoutId: m.checkoutId, step: m.step, channel: m.channel, at, sandbox: true as const }))] }))
    setNote(`${due.length} message${due.length === 1 ? "" : "s"} marked as sent in the sandbox. Nothing left this page: no email, no WhatsApp. At most one message per customer is sent in each run.`)
  }

  return (
    <div className="wrap stack">
      <s-banner tone="info" heading="Sandbox customers">
        These eight customers are made up, with example.com addresses and Ofcom&apos;s drama phone numbers. Nothing on this page sends an email or a WhatsApp
        message; the demo clock and the sent log live in this browser.
      </s-banner>

      <s-section heading="Demo clock">
        <s-stack gap="base">
          <s-paragraph>
            <s-text type="strong">{dayTime(now)}</s-text> <s-text color="subdued">(UK time)</s-text>
          </s-paragraph>
          <s-stack direction="inline" gap="small-200">
            <s-button onClick={() => move(60)}>+1 hour</s-button>
            <s-button onClick={() => move(180)}>+3 hours</s-button>
            <s-button onClick={() => move(720)}>+12 hours</s-button>
            <s-button variant="primary" onClick={markSent} disabled={!due.length || undefined}>
              {`Mark ${due.length} due message${due.length === 1 ? "" : "s"} as sent (sandbox)`}
            </s-button>
            <s-button variant="tertiary" onClick={() => { setNote(null); update((st) => ({ ...st, skipMin: 0, log: [...SENT_BEFORE] })) }}>
              Back to the start
            </s-button>
          </s-stack>
          <s-stack direction="inline" gap="small-200">
            {(Object.keys(STATUS) as PlannedMessage["status"][]).map((k) => (
              <s-badge key={k} tone={STATUS[k].tone}>{`${STATUS[k].label}: ${counts[k] ?? 0}`}</s-badge>
            ))}
          </s-stack>
          {note ? <s-banner tone="success" heading="Marked as sent">{note}</s-banner> : null}
        </s-stack>
      </s-section>

      <s-section heading="The rules every message passes">
        <s-unordered-list>
          <s-list-item>Email only when Shopify says the customer&apos;s email marketing state is SUBSCRIBED. A reminder to finish a purchase is marketing, so no consent means no email.</s-list-item>
          <s-list-item>{`WhatsApp only when Shopify's WhatsApp marketing consent is SUBSCRIBED, and only with the approved "${WA_TEMPLATE.name}" template (category ${WA_TEMPLATE.category}). Every message says how to stop.`}</s-list-item>
          <s-list-item>Nothing between 9 pm and 8 am UK time; anything due then waits until 8 am.</s-list-item>
          <s-list-item>At most one message a day to a customer, across both channels.</s-list-item>
          <s-list-item>Reminders stop when the order is placed, and 72 hours after the checkout.</s-list-item>
        </s-unordered-list>
      </s-section>

      <div className="stack">
        {rows.map(({ co, msgs }) => (
          <s-section key={co.id} heading={co.customer.name}>
            <s-stack gap="base">
              <s-paragraph>
                {`${co.lines.map((l) => `${title(l.productId)}${l.qty > 1 ? ` × ${l.qty}` : ""}`).join(", ")} · ${formatGBP(co.totalP)}`}
                <br />
                <s-text color="subdued">{co.completedAt ? `Order placed ${ago(Date.parse(co.completedAt), now)}` : `Left at checkout ${ago(Date.parse(co.createdAt), now)} (${dayTime(Date.parse(co.createdAt))})`}</s-text>
              </s-paragraph>
              <s-stack direction="inline" gap="small-200">
                <s-badge tone={EMAIL[co.emailConsent].tone}>{EMAIL[co.emailConsent].label}</s-badge>
                <s-badge tone={co.whatsapp ? "success" : "neutral"}>{co.whatsapp ? "WhatsApp: opted in" : co.customer.phone ? "WhatsApp: no consent" : "WhatsApp: no phone"}</s-badge>
              </s-stack>
              {co.whatsapp ? <s-text color="subdued">{`WhatsApp consent: ${co.whatsapp.source}, ${dayTime(Date.parse(co.whatsapp.optedInAt))}.`}</s-text> : null}
              <s-table>
                <s-table-header-row>
                  <s-table-header listSlot="primary">Step</s-table-header>
                  <s-table-header listSlot="kicker">Status</s-table-header>
                  <s-table-header listSlot="inline">When</s-table-header>
                  <s-table-header listSlot="labeled">Why</s-table-header>
                  <s-table-header>Preview</s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {msgs.map((m) => (
                    <s-table-row key={m.step}>
                      <s-table-cell>{STEP[m.step]?.label ?? m.step}</s-table-cell>
                      <s-table-cell>
                        <s-badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</s-badge>
                      </s-table-cell>
                      <s-table-cell>{dayTime(Date.parse(m.dueAt))}</s-table-cell>
                      <s-table-cell>{m.why || (m.status === "due" ? "Consent checked; inside sending hours." : "Consent checked.")}</s-table-cell>
                      <s-table-cell>
                        {m.status === "blocked" ? (
                          <s-text color="subdued">Nothing to preview</s-text>
                        ) : (
                          <s-button variant="tertiary" commandFor="preview" command="--show" onClick={() => setPreview({ co, m })} accessibilityLabel={`Preview ${STEP[m.step]?.label ?? m.step} for ${co.customer.name}`}>
                            Preview
                          </s-button>
                        )}
                      </s-table-cell>
                    </s-table-row>
                  ))}
                </s-table-body>
              </s-table>
            </s-stack>
          </s-section>
        ))}
      </div>

      <s-modal id="preview" heading={preview ? `${preview.m.channel === "email" ? "Email" : "WhatsApp"} to ${preview.co.customer.name}` : "Preview"}>
        {preview ? <PreviewBody p={preview} /> : <s-paragraph>Pick a message to preview.</s-paragraph>}
      </s-modal>
    </div>
  )
}

function PreviewBody({ p }: { p: NonNullable<Preview> }) {
  if (p.m.channel === "email") {
    const e = emailFor(p.co, p.m.step, CATALOGUE)
    return (
      <s-stack gap="base">
        <s-text color="subdued">{`To ${e.to} · Subject: ${e.subject}`}</s-text>
        <div className="receipt p-4 text-[0.95rem] leading-relaxed whitespace-pre-wrap" style={{ overflowWrap: "anywhere" }}>
          {e.text}
        </div>
        <s-text color="subdued">Sandbox preview. A real install sends it through the email adapter only while the customer is still SUBSCRIBED.</s-text>
      </s-stack>
    )
  }
  const w = whatsappFor(p.co, CATALOGUE)
  return (
    <s-stack gap="base">
      <s-text color="subdued">{`To ${w.to} · Template ${w.template} (${w.language}, ${w.category})`}</s-text>
      <div className="wa-bubble">
        <p className="m-0">{w.body}</p>
        <p className="m-0 mt-2 border-t border-[#b9dca6] pt-2 text-center font-semibold text-[#14532d]">{w.button}</p>
      </div>
      <s-text color="subdued">{`Template parameters: ${w.params.map((x, i) => `{{${i + 1}}} = "${x}"`).join(", ")}. Business-started WhatsApp messages must use a template Meta has approved.`}</s-text>
    </s-stack>
  )
}
