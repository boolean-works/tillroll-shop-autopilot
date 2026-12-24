"use client"

import { useState } from "react"
import { CATALOGUE, productBySku } from "@/content/catalogue"
import { SHOP } from "@/content/shop"
import { STALL_CSV } from "@/content/stock"
import type { StockCsv } from "@/engine/csv"
import { lowStock } from "@/engine/lowstock"
import { dayTime } from "@/engine/time"
import type { SyncAction } from "@/engine/types"
import { resetSandbox, update, useSandbox } from "@/lib/demo"
import { usePolarisReady } from "@/lib/polaris"

type Plan = { csv: StockCsv; plan: SyncAction[]; counts: Record<SyncAction["kind"], number> }
const ORDER: Record<SyncAction["kind"], number> = { review: 0, merge: 1, "push-to-shopify": 2, "push-to-channel": 3, unmatched: 4, "in-sync": 5 }
const KIND: Record<SyncAction["kind"], { label: string; tone: "critical" | "info" | "success" | "neutral" | "caution" | "warning" }> = {
  review: { label: "Needs you", tone: "critical" },
  merge: { label: "Both sold: merged", tone: "info" },
  "push-to-shopify": { label: "Stall → Shopify", tone: "info" },
  "push-to-channel": { label: "Shopify → stall", tone: "info" },
  unmatched: { label: "One side only", tone: "warning" },
  "in-sync": { label: "In sync", tone: "success" },
}
const title = (sku: string) => productBySku(sku)?.title ?? "Not in the catalogue"

function sides(a: SyncAction): { shopify: string; sheet: string; result: string } {
  switch (a.kind) {
    case "in-sync": return { shopify: String(a.qty), sheet: String(a.qty), result: String(a.qty) }
    case "push-to-channel": return { shopify: String(a.to), sheet: String(a.from), result: String(a.to) }
    case "push-to-shopify": return { shopify: String(a.from), sheet: String(a.to), result: String(a.to) }
    case "merge": return { shopify: String(a.shopify), sheet: String(a.channel), result: String(a.to) }
    case "review": return { shopify: String(a.shopify), sheet: String(a.channel), result: "You decide" }
    case "unmatched": return { shopify: a.side === "shopify" ? "listed" : "—", sheet: a.side === "channel" ? "listed" : "—", result: "Left alone" }
  }
}

export function StockApp() {
  const s = useSandbox()
  const [csvDraft, setCsvDraft] = useState<string | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [decisions, setDecisions] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: "success" | "critical" | "warning"; text: string } | null>(null)
  const [saleSku, setSaleSku] = useState(CATALOGUE[0].sku)
  const [lastCsv, setLastCsv] = useState<string | null>(null)
  const polaris = usePolarisReady()
  if (!s || !polaris) return <div className="wrap" style={{ minHeight: "60vh" }} />
  const csv = csvDraft ?? s.stock.channelCsv
  const alerts = lowStock(CATALOGUE, s.stock.shopify, { threshold: SHOP.lowStockDefault, leadTimeDays: SHOP.leadTimeDays })

  async function runPlan() {
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch("/api/sync/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ csv, shopify: s!.stock.shopify, base: s!.stock.base }) })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error ?? `The server said ${res.status}.`)
      setPlan(j)
      setDecisions({})
    } catch (e) {
      setMsg({ tone: "critical", text: e instanceof Error ? e.message : "Couldn't plan the sync." })
    } finally {
      setBusy(false)
    }
  }

  async function apply() {
    if (!plan) return
    setBusy(true)
    setMsg(null)
    const chosen = Object.fromEntries(Object.entries(decisions).filter(([, v]) => /^\d+$/.test(v.trim())).map(([k, v]) => [k, Number(v)]))
    try {
      const res = await fetch("/api/sync/apply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ csv, shopify: s!.stock.shopify, base: s!.stock.base, decisions: chosen }) })
      const j = (await res.json()) as { shopify: Record<string, number>; base: Record<string, number>; held: string[]; csv: string; error?: string }
      if (!res.ok) throw new Error(j.error ?? `The server said ${res.status}.`)
      const changedShopify = Object.entries(j.shopify).filter(([k, v]) => s!.stock.shopify[k] !== v).length
      update((st) => ({
        ...st,
        stock: { ...st.stock, shopify: { ...st.stock.shopify, ...j.shopify }, base: { ...st.stock.base, ...j.base }, channelCsv: j.csv, lastSync: new Date().toISOString(), syncs: st.stock.syncs + 1 },
      }))
      setCsvDraft(null)
      setLastCsv(j.csv)
      setPlan(null)
      setMsg({
        tone: j.held.length ? "warning" : "success",
        text: `Sync applied in the sandbox: ${changedShopify} Shopify count${changedShopify === 1 ? "" : "s"} changed and the stall sheet updated.${j.held.length ? ` Held back for a decision: ${j.held.join(", ")}.` : ""} A real install writes to Shopify with inventorySetQuantities, and a sale that lands mid-sync makes that write fail instead of being overwritten.`,
      })
    } catch (e) {
      setMsg({ tone: "critical", text: e instanceof Error ? e.message : "Couldn't apply the sync." })
    } finally {
      setBusy(false)
    }
  }

  const reviews = plan?.plan.filter((a) => a.kind === "review") ?? []
  const decided = reviews.filter((a) => /^\d+$/.test((decisions[a.sku] ?? "").trim())).length

  return (
    <div className="wrap stack">
      <s-banner tone="info" heading="Sandbox stock">
        {`Shopify here is a sandbox copy of ${SHOP.name}'s counts, and the second channel is the ${SHOP.channel.toLowerCase()}. Everything stays in this browser. Last sync: ${dayTime(Date.parse(s.stock.lastSync))}.`}
      </s-banner>

      <div className="cols">
        <s-section heading="The stall's stock sheet">
          <s-stack gap="base">
            <s-paragraph>Any CSV with a SKU column and a quantity column. Bad rows are listed, never guessed.</s-paragraph>
            <s-drop-zone
              label="Upload a CSV"
              accept=".csv,text/csv"
              onChange={async (e) => {
                const f = e.currentTarget.files?.[0]
                if (!f) return
                if (f.size > 200_000) return setMsg({ tone: "critical", text: "That file is over 200 KB." })
                setCsvDraft(await f.text())
                setPlan(null)
              }}
            />
            <s-text-area label="Or edit the sheet here" rows={10} value={csv} onInput={(e) => { setCsvDraft(e.currentTarget.value); setPlan(null) }} />
            <s-stack direction="inline" gap="small-200">
              <s-button onClick={() => { setCsvDraft(STALL_CSV); setPlan(null) }}>Use the sample sheet</s-button>
              <s-button href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download="stall-stock.csv">
                Download this sheet
              </s-button>
            </s-stack>
          </s-stack>
        </s-section>

        <s-section heading="Shopify (sandbox) since the last sync">
          <s-stack gap="base">
            <s-paragraph>Record a sale on the website to see how the sync treats it.</s-paragraph>
            <s-stack direction="inline" gap="small-200" alignItems="end">
              <s-select label="Product" value={saleSku} onChange={(e) => setSaleSku(e.currentTarget.value)}>
                {CATALOGUE.map((p) => (
                  <s-option key={p.sku} value={p.sku}>{`${p.title} (${s.stock.shopify[p.sku] ?? 0} left)`}</s-option>
                ))}
              </s-select>
              <s-button
                onClick={() => {
                  update((st) => ({ ...st, stock: { ...st.stock, shopify: { ...st.stock.shopify, [saleSku]: Math.max(0, (st.stock.shopify[saleSku] ?? 0) - 1) } } }))
                  setPlan(null)
                }}
              >
                Record a Shopify sale
              </s-button>
            </s-stack>
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Product</s-table-header>
                <s-table-header listSlot="labeled">Last sync → Shopify now</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {CATALOGUE.filter((p) => s.stock.shopify[p.sku] !== s.stock.base[p.sku]).map((p) => (
                  <s-table-row key={p.sku}>
                    <s-table-cell>{p.title}</s-table-cell>
                    <s-table-cell>{`${s.stock.base[p.sku] ?? "—"} → ${s.stock.shopify[p.sku] ?? "—"}`}</s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
            <s-text color="subdued">Only products whose Shopify count moved since the last sync are listed.</s-text>
          </s-stack>
        </s-section>
      </div>

      <s-section heading="Sync">
        <s-stack gap="base">
          <s-stack direction="inline" gap="small-200">
            <s-button variant="primary" onClick={runPlan} loading={busy || undefined} disabled={busy || undefined}>
              Plan the sync
            </s-button>
            <s-button onClick={apply} disabled={!plan || busy || undefined}>
              {reviews.length ? `Apply the sync (${decided} of ${reviews.length} decided)` : "Apply the sync (sandbox)"}
            </s-button>
            <s-button variant="tertiary" onClick={() => { resetSandbox(); setPlan(null); setCsvDraft(null); setMsg(null); setLastCsv(null) }}>
              Reset the demo
            </s-button>
          </s-stack>
          {msg ? (
            <s-banner tone={msg.tone} heading={msg.tone === "critical" ? "That didn't work" : "Sync applied"}>
              {msg.text}
            </s-banner>
          ) : null}
          {lastCsv && !plan ? (
            <s-button href={`data:text/csv;charset=utf-8,${encodeURIComponent(lastCsv)}`} download="stall-stock-synced.csv">
              Download the updated stall sheet
            </s-button>
          ) : null}
          {plan ? (
            <s-stack gap="base">
              {plan.csv.errors.length ? (
                <s-banner tone="warning" heading={`${plan.csv.errors.length} row${plan.csv.errors.length === 1 ? "" : "s"} skipped in the sheet`}>
                  <s-unordered-list>
                    {plan.csv.errors.map((e, i) => (
                      <s-list-item key={i}>{`Line ${e.line}: ${e.message}`}</s-list-item>
                    ))}
                  </s-unordered-list>
                </s-banner>
              ) : null}
              <s-stack direction="inline" gap="small-200">
                {(Object.keys(ORDER) as SyncAction["kind"][]).map((k) => (
                  <s-badge key={k} tone={KIND[k].tone}>{`${KIND[k].label}: ${plan.counts[k]}`}</s-badge>
                ))}
              </s-stack>
              {reviews.length ? (
                <s-stack gap="small-200">
                  <s-heading>{`Needs you (${reviews.length})`}</s-heading>
                  {reviews.map((a) =>
                    a.kind === "review" ? (
                      <s-box key={a.sku} padding="base" border="base" borderRadius="base">
                        <s-stack gap="small-200">
                          <s-text type="strong">{`${title(a.sku)} (${a.sku})`}</s-text>
                          <s-paragraph>{`Shopify ${a.shopify}, stall ${a.channel}${Number.isFinite(a.base) ? `, last sync ${a.base}` : ""}. ${a.why}`}</s-paragraph>
                          <s-number-field
                            label="Set both sides to"
                            min={0}
                            max={100000}
                            value={decisions[a.sku] ?? ""}
                            details={a.suggested === null ? "No suggestion: count it on the shelf. Leave blank to hold it back." : `Suggested: ${a.suggested}. Leave blank to hold it back.`}
                            onInput={(e) => setDecisions((d) => ({ ...d, [a.sku]: e.currentTarget.value }))}
                          />
                          {a.suggested !== null ? (
                            <s-button variant="tertiary" onClick={() => setDecisions((d) => ({ ...d, [a.sku]: String(a.suggested) }))} accessibilityLabel={`Use the suggestion (${a.suggested}) for ${title(a.sku)}`}>
                              {`Use the suggestion (${a.suggested})`}
                            </s-button>
                          ) : null}
                        </s-stack>
                      </s-box>
                    ) : null,
                  )}
                </s-stack>
              ) : null}
              <s-table>
                <s-table-header-row>
                  <s-table-header listSlot="primary">Product</s-table-header>
                  <s-table-header listSlot="kicker">What happens</s-table-header>
                  <s-table-header format="numeric" listSlot="labeled">Shopify</s-table-header>
                  <s-table-header format="numeric" listSlot="labeled">Stall</s-table-header>
                  <s-table-header listSlot="labeled">Result</s-table-header>
                  <s-table-header listSlot="labeled">Why</s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {[...plan.plan].sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.sku.localeCompare(b.sku)).map((a) => {
                    const v = sides(a)
                    return (
                      <s-table-row key={a.sku}>
                        <s-table-cell>
                          <s-stack gap="none">
                            <s-text type="strong">{title(a.sku)}</s-text>
                            <s-text color="subdued">{a.sku}</s-text>
                          </s-stack>
                        </s-table-cell>
                        <s-table-cell>
                          <s-badge tone={KIND[a.kind].tone}>{KIND[a.kind].label}</s-badge>
                        </s-table-cell>
                        <s-table-cell>{v.shopify}</s-table-cell>
                        <s-table-cell>{v.sheet}</s-table-cell>
                        <s-table-cell>
                          {a.kind === "review" ? (/^\d+$/.test((decisions[a.sku] ?? "").trim()) ? `${decisions[a.sku].trim()} (your decision)` : "Held unless you decide") : v.result}
                        </s-table-cell>
                        <s-table-cell>{"why" in a ? a.why : "Same on both sides."}</s-table-cell>
                      </s-table-row>
                    )
                  })}
                </s-table-body>
              </s-table>
              {reviews.length ? <s-text color="subdued">Anything you leave blank is held back and stays as it is on both sides.</s-text> : null}
            </s-stack>
          ) : (
            <s-paragraph>Press Plan the sync. Nothing changes until you apply it, and anything risky waits for your decision.</s-paragraph>
          )}
        </s-stack>
      </s-section>

      <s-section heading={`Low-stock alerts (${alerts.length})`}>
        <s-stack gap="base">
          <s-paragraph>{`From the Shopify counts above. "Low" is at or under the alert level (${SHOP.lowStockDefault} unless set per product); "Watch" means the last 28 days' sales run it out before a ${SHOP.leadTimeDays}-day restock could arrive.`}</s-paragraph>
          {alerts.length ? (
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Product</s-table-header>
                <s-table-header listSlot="kicker">Level</s-table-header>
                <s-table-header format="numeric" listSlot="labeled">Left</s-table-header>
                <s-table-header listSlot="labeled">Why</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {alerts.map((a) => (
                  <s-table-row key={a.sku}>
                    <s-table-cell>{a.title}</s-table-cell>
                    <s-table-cell>
                      <s-badge tone={a.level === "out" ? "critical" : a.level === "low" ? "warning" : "caution"}>{a.level === "out" ? "Out" : a.level === "low" ? "Low" : "Watch"}</s-badge>
                    </s-table-cell>
                    <s-table-cell>{String(a.qty)}</s-table-cell>
                    <s-table-cell>{a.why}</s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          ) : (
            <s-paragraph>Nothing is low.</s-paragraph>
          )}
        </s-stack>
      </s-section>
    </div>
  )
}
