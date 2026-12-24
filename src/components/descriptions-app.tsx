"use client"

import { useMemo, useRef, useState } from "react"
import { CATALOGUE, productById } from "@/content/catalogue"
import { SHOP } from "@/content/shop"
import { checkDescription, proposalText } from "@/engine/claims"
import { changeRatio, diffWords, readable } from "@/engine/diff"
import type { ClaimFlag, Product, Proposal } from "@/engine/types"
import { resetSandbox, update, useSandbox, type Draft, type SandboxState } from "@/lib/demo"
import { usePolarisReady } from "@/lib/polaris"
import { useStatus } from "@/lib/use-status"
import { DiffView } from "./diff-view"

const BLOCKING = new Set<ClaimFlag["kind"]>(["unsupported-claim", "banned-word", "price"])
const TODAY = Object.fromEntries(CATALOGUE.map((p) => [p.id, p.description.trim() ? checkDescription(p.description, p) : []]))

type DraftResponse = { writer: "template" | "claude"; notice: string | null; drafts: { productId: string; proposal: Proposal; flags: ClaimFlag[]; error?: string }[]; error?: string }

function todayBadge(p: Product) {
  if (!p.description.trim()) return <s-badge tone="warning">No description</s-badge>
  const n = TODAY[p.id].length
  return n ? <s-badge tone="critical">{`${n} to fix`}</s-badge> : <s-badge tone="success">Looks fine</s-badge>
}

function draftBadge(s: SandboxState, id: string) {
  if (s.published[id]) return <s-badge tone="success">Published (sandbox)</s-badge>
  const d = s.drafts[id]
  if (!d) return <s-text color="subdued">None yet</s-text>
  if (d.status === "approved") return <s-badge tone="info">Approved, not published</s-badge>
  if (d.status === "rejected") return <s-badge tone="neutral">Rejected</s-badge>
  return <s-badge tone="caution">To review</s-badge>
}

export function DescriptionsApp() {
  const s = useSandbox()
  const status = useStatus()
  const [selected, setSelected] = useState<string[]>([])
  const [writer, setWriter] = useState<"template" | "claude">("template")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: "info" | "critical" | "success"; text: string } | null>(null)
  const [reviewId, setReviewId] = useState<string | null>(null)
  const reviewRef = useRef<HTMLDivElement>(null)
  const polaris = usePolarisReady()

  const needsWork = useMemo(() => CATALOGUE.filter((p) => !p.description.trim() || TODAY[p.id].length).map((p) => p.id), [])
  const approved = s ? Object.entries(s.drafts).filter(([id, d]) => d.status === "approved" && !s.published[id]) : []

  async function writeDrafts(ids: string[]) {
    if (!ids.length) return
    setBusy(true)
    setMessage(null)
    try {
      let notice: string | null = null
      let made = 0
      for (let i = 0; i < ids.length; i += 6) {
        const res = await fetch("/api/describe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: ids.slice(i, i + 6), writer }) })
        const j = (await res.json()) as DraftResponse
        if (!res.ok) throw new Error(j.error ?? `The server said ${res.status}.`)
        notice = j.notice ?? notice
        made += j.drafts.length
        update((st) => {
          const drafts = { ...st.drafts }
          for (const d of j.drafts) drafts[d.productId] = { proposal: d.proposal, flags: d.flags, status: "review" }
          const published = { ...st.published }
          for (const d of j.drafts) delete published[d.productId]
          return { ...st, drafts, published }
        })
      }
      setMessage({ tone: notice ? "info" : "success", text: `${made} draft${made === 1 ? "" : "s"} ready to review. Nothing has been published.${notice ? ` ${notice}` : ""}` })
      setSelected([])
      if (ids.length === 1) openReview(ids[0])
    } catch (e) {
      setMessage({ tone: "critical", text: e instanceof Error ? e.message : "Couldn't write drafts." })
    } finally {
      setBusy(false)
    }
  }

  function openReview(id: string) {
    setReviewId(id)
    requestAnimationFrame(() => reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
  }

  async function publish(id: string, d: Draft) {
    const text = d.edited ?? { paragraphs: d.proposal.paragraphs, bullets: d.proposal.bullets }
    const res = await fetch("/api/describe/publish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ productId: id, ...text, approvedBy: d.approvedBy ?? "Shop owner" }),
    })
    const j = (await res.json()) as { descriptionHtml?: string; error?: string; flags?: ClaimFlag[] }
    if (!res.ok || !j.descriptionHtml) throw new Error(j.flags?.length ? `${j.error} ${j.flags.map((f) => f.text).join(" ")}` : (j.error ?? "Publish failed."))
    update((st) => ({ ...st, published: { ...st.published, [id]: { text: proposalText(text), html: j.descriptionHtml!, at: Date.now(), source: d.proposal.source, approvedBy: d.approvedBy ?? "Shop owner" } } }))
  }

  async function publishApproved() {
    if (!s) return
    setBusy(true)
    setMessage(null)
    let n = 0
    try {
      for (const [id, d] of approved) {
        await publish(id, d)
        n++
      }
      setMessage({ tone: "success", text: `Published ${n} approved description${n === 1 ? "" : "s"} to the sandbox catalogue. A real install sends each one to Shopify with productUpdate.` })
    } catch (e) {
      setMessage({ tone: "critical", text: e instanceof Error ? e.message : "Publish failed." })
    } finally {
      setBusy(false)
    }
  }

  const toggle = (id: string, on: boolean) => setSelected((cur) => (on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id)))
  if (!polaris) return <div className="wrap" style={{ minHeight: "60vh" }} />

  return (
    <div className="wrap stack">
      <s-banner tone="info" heading="Sandbox shop">
        {`${SHOP.name} is a made-up homeware shop in ${SHOP.area}. Drafts, approvals and publishing are kept in this browser only; nothing reaches a real Shopify store.`}
      </s-banner>

      <s-section heading="Write drafts">
        <s-stack gap="base">
          <s-select
            label="Writer"
            value={writer}
            onChange={(e) => setWriter(e.currentTarget.value === "claude" ? "claude" : "template")}
            details={
              status?.claude
                ? `Claude (${status.model}) writes in the brand voice; every draft is still checked and needs your approval.`
                : "The AI writer is off on this public demo (no API key is set), so the template writer drafts from the product facts. It never invents a claim."
            }
          >
            <s-option value="template">Template writer (product facts only)</s-option>
            <s-option value="claude" disabled={status?.claude ? undefined : true}>
              {status?.claude ? "Claude (AI, brand voice)" : "Claude (off on this demo)"}
            </s-option>
          </s-select>
          <s-stack direction="inline" gap="small-200">
            <s-button onClick={() => setSelected(needsWork)} disabled={busy || undefined}>
              {`Select the ${needsWork.length} that need work`}
            </s-button>
            <s-button variant="primary" onClick={() => writeDrafts(selected)} disabled={busy || !selected.length || undefined} loading={busy || undefined}>
              {selected.length ? `Write ${selected.length} draft${selected.length === 1 ? "" : "s"}` : "Write drafts"}
            </s-button>
            <s-button onClick={publishApproved} disabled={busy || !approved.length || undefined}>
              {`Publish ${approved.length} approved (sandbox)`}
            </s-button>
            <s-button variant="tertiary" onClick={() => { resetSandbox(); setSelected([]); setReviewId(null); setMessage(null) }}>
              Reset the demo
            </s-button>
          </s-stack>
          {message ? (
            <s-banner tone={message.tone} heading={message.tone === "critical" ? "That didn't work" : "Done"}>
              {message.text}
            </s-banner>
          ) : null}
        </s-stack>
      </s-section>

      <s-section heading={`Catalogue (${CATALOGUE.length} products)`} padding="none">
        <s-table>
          <s-table-header-row>
            <s-table-header listSlot="primary">Product (tick to pick)</s-table-header>
            <s-table-header listSlot="inline">Description today</s-table-header>
            <s-table-header listSlot="inline">Draft</s-table-header>
            <s-table-header listSlot="inline">Review</s-table-header>
          </s-table-header-row>
          <s-table-body>
            {CATALOGUE.map((p) => (
              <s-table-row key={p.id}>
                <s-table-cell>
                  <s-checkbox label={p.title} details={p.sku} checked={selected.includes(p.id) || undefined} onChange={(e) => toggle(p.id, e.currentTarget.checked)} />
                </s-table-cell>
                <s-table-cell>{todayBadge(p)}</s-table-cell>
                <s-table-cell>{s ? draftBadge(s, p.id) : null}</s-table-cell>
                <s-table-cell>
                  <s-button variant="tertiary" onClick={() => openReview(p.id)} accessibilityLabel={`Review ${p.title}`}>
                    Review
                  </s-button>
                </s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
      </s-section>

      <div ref={reviewRef} className="scroll-mt-24">
        {reviewId && s ? (
          <Review key={`${reviewId}:${s.drafts[reviewId]?.proposal.paragraphs.join("").length ?? 0}:${s.drafts[reviewId]?.status ?? "none"}`} id={reviewId} s={s} busy={busy} onWrite={() => writeDrafts([reviewId])} onPublish={publish} />
        ) : (
          <s-section heading="Review">
            <s-paragraph>Pick a product and press Review to compare today&apos;s description with the draft, word by word.</s-paragraph>
          </s-section>
        )}
      </div>
    </div>
  )
}

function Review({ id, s, busy, onWrite, onPublish }: { id: string; s: SandboxState; busy: boolean; onWrite: () => void; onPublish: (id: string, d: Draft) => Promise<void> }) {
  const p = productById(id)!
  const d = s.drafts[id]
  const start = d?.edited ?? (d ? { paragraphs: d.proposal.paragraphs, bullets: d.proposal.bullets } : null)
  const [prose, setProse] = useState(start ? start.paragraphs.join("\n\n") : "")
  const [bullets, setBullets] = useState(start ? start.bullets.join("\n") : "")
  const [who, setWho] = useState(d?.approvedBy ?? "Shop owner")
  const [err, setErr] = useState<string | null>(null)
  const [publishing, setPublishing] = useState(false)
  const paragraphs = prose.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
  const bulletList = bullets.split("\n").map((x) => x.trim()).filter(Boolean)
  const text = proposalText({ paragraphs, bullets: bulletList })
  const flags = d ? checkDescription(text, p, { full: true, prose: paragraphs.join(" ") }) : []
  const blocking = flags.filter((f) => BLOCKING.has(f.kind))
  const ops = d ? diffWords(p.description, text) : []
  const published = s.published[id]

  const save = (status: Draft["status"]) =>
    update((st) => ({ ...st, drafts: { ...st.drafts, [id]: { ...st.drafts[id], edited: { paragraphs, bullets: bulletList }, status, decidedAt: Date.now(), approvedBy: status === "approved" ? who.trim() : undefined } } }))

  return (
    <s-section heading={`Review: ${p.title}`}>
      <s-stack gap="large-100">
        {TODAY[id].length ? (
          <s-banner tone="critical" heading={`Today's description has ${TODAY[id].length} problem${TODAY[id].length === 1 ? "" : "s"}`}>
            <s-unordered-list>
              {TODAY[id].map((f, i) => (
                <s-list-item key={i}>{f.text}</s-list-item>
              ))}
            </s-unordered-list>
          </s-banner>
        ) : null}

        <s-box padding="base" background="subdued" borderRadius="base">
          <s-stack gap="small-200">
            <s-heading>The product facts (the only things a draft may claim)</s-heading>
            <s-unordered-list>
              <s-list-item>{`Material: ${p.facts.material}`}</s-list-item>
              <s-list-item>{`Size: ${p.facts.dimensions}`}</s-list-item>
              {p.facts.colour ? <s-list-item>{`Colour: ${p.facts.colour}`}</s-list-item> : null}
              <s-list-item>{`Care: ${p.facts.care}`}</s-list-item>
              {p.facts.madeIn ? <s-list-item>{`Made in: ${p.facts.madeIn}`}</s-list-item> : null}
              {p.facts.madeBy ? <s-list-item>{`Maker: ${p.facts.madeBy}`}</s-list-item> : null}
              {(p.facts.claims ?? []).map((c, i) => (
                <s-list-item key={i}>{`Claim: ${c.claim} (evidence: ${c.evidence})`}</s-list-item>
              ))}
            </s-unordered-list>
          </s-stack>
        </s-box>

        {!d ? (
          <s-stack gap="base">
            <s-heading>Today&apos;s description</s-heading>
            <s-paragraph>{p.description.trim() || "(empty)"}</s-paragraph>
            <s-button variant="primary" onClick={onWrite} disabled={busy || undefined} loading={busy || undefined}>
              Write a draft for this product
            </s-button>
          </s-stack>
        ) : (
          <>
            <s-stack gap="small-200">
              <s-heading>What changes</s-heading>
              <s-text color="subdued">{`${Math.round(changeRatio(ops) * 100)}% of the new text is new. Struck-through red is removed; underlined green is added. Written by the ${d.proposal.source === "claude" ? `Claude writer (${d.proposal.model ?? "Claude"})` : "template writer"}.`}</s-text>
              <div className="receipt p-4">
                <DiffView ops={readable(ops)} />
              </div>
            </s-stack>

            <s-stack gap="base">
              <s-text-area label="Description (blank line between paragraphs)" rows={8} value={prose} onInput={(e) => setProse(e.currentTarget.value)} />
              <s-text-area label="Fact list (one per line)" rows={4} value={bullets} onInput={(e) => setBullets(e.currentTarget.value)} />
              {d.proposal.note ? <s-banner tone="info" heading="Note from the writer">{d.proposal.note}</s-banner> : null}
              {flags.length ? (
                <s-banner tone={blocking.length ? "critical" : "warning"} heading={blocking.length ? "Fix these before approving" : "Worth a look"}>
                  <s-unordered-list>
                    {flags.map((f, i) => (
                      <s-list-item key={i}>{f.text}</s-list-item>
                    ))}
                  </s-unordered-list>
                </s-banner>
              ) : (
                <s-banner tone="success" heading="Checks passed">
                  Every claim is backed by the product facts, the length and voice rules are met, and size and care are included.
                </s-banner>
              )}
              <s-text-field label="Approved by" value={who} onInput={(e) => setWho(e.currentTarget.value)} details="Recorded with the approval. Nothing is published without a name here." />
            </s-stack>

            <s-stack direction="inline" gap="small-200">
              <s-button variant="primary" disabled={blocking.length > 0 || !who.trim() || d.status === "approved" || undefined} onClick={() => save("approved")}>
                {d.status === "approved" ? "Approved" : "Approve this draft"}
              </s-button>
              <s-button
                disabled={d.status !== "approved" || publishing || undefined}
                loading={publishing || undefined}
                onClick={async () => {
                  setErr(null)
                  setPublishing(true)
                  try {
                    await onPublish(id, { ...d, edited: { paragraphs, bullets: bulletList }, approvedBy: who.trim() })
                  } catch (e) {
                    setErr(e instanceof Error ? e.message : "Publish failed.")
                  } finally {
                    setPublishing(false)
                  }
                }}
              >
                Publish to the sandbox catalogue
              </s-button>
              <s-button variant="tertiary" tone="critical" onClick={() => save("rejected")} disabled={d.status === "rejected" || undefined}>
                Reject the draft
              </s-button>
              <s-button variant="tertiary" onClick={onWrite} disabled={busy || undefined}>
                Write it again
              </s-button>
            </s-stack>
            {err ? <s-banner tone="critical" heading="Not published">{err}</s-banner> : null}
            {published ? (
              <s-stack gap="small-200">
                <s-banner tone="success" heading="Published to the sandbox catalogue">
                  {`Approved by ${published.approvedBy}. In a real install this exact HTML goes to Shopify through productUpdate (descriptionHtml).`}
                </s-banner>
                <pre className="codeblock" tabIndex={0} aria-label="The HTML that would be sent to Shopify">
                  {published.html}
                </pre>
              </s-stack>
            ) : null}
          </>
        )}
      </s-stack>
    </s-section>
  )
}
