import Anthropic from "@anthropic-ai/sdk"
import { z } from "zod"
import { SHOP, VOICE } from "@/content/shop"
import { checkDescription, proposalText } from "@/engine/claims"
import type { ClaimFlag, Product, Proposal } from "@/engine/types"

/**
 * The Claude writer. Off unless ANTHROPIC_API_KEY is set; the model comes from TILLROLL_MODEL (default
 * claude-opus-5-5), at low effort, with the API's server-side fallback.
 *
 * Opus 5.5 rejects a forced tool_choice, so the prompt asks for the tool, `strict: true` guarantees the shape, and a
 * reply without a tool call gets one re-prompt. The draft is checked like any other: claims must be backed by the
 * product facts, and the brand voice rules apply. Nothing is published: a person reviews the diff and approves it.
 */
export const DEFAULT_MODEL = "claude-opus-5-5"
export const claudeEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY)
export const claudeModel = () => process.env.TILLROLL_MODEL || DEFAULT_MODEL

export const TOOL = {
  name: "write_description",
  description: "Record a product description draft for the shop owner to review. It is never published without their approval.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      paragraphs: { type: "array", items: { type: "string" }, description: "One to three short paragraphs of prose, 60 to 110 words in total." },
      bullets: { type: "array", items: { type: "string" }, description: "Three to five short fact lines: size, material, colour if any, care." },
      seo_title: { type: "string", description: "At most 70 characters." },
      seo_description: { type: "string", description: "At most 160 characters." },
      facts_used: { type: "array", items: { type: "string" }, description: "Each product fact the draft relies on, copied from the facts given." },
      note_for_reviewer: { type: ["string", "null"], description: "Anything the owner should check, such as a fact that seems to be missing." },
    },
    required: ["paragraphs", "bullets", "seo_title", "seo_description", "facts_used", "note_for_reviewer"],
    additionalProperties: false,
  },
} as const

const Out = z.object({
  paragraphs: z.array(z.string().max(1200)).min(1).max(4),
  bullets: z.array(z.string().max(200)).max(8),
  seo_title: z.string().max(200),
  seo_description: z.string().max(400),
  facts_used: z.array(z.string().max(300)).max(20),
  note_for_reviewer: z.string().max(600).nullable(),
})

export function systemPrompt(): string {
  return [
    `You write product descriptions for ${SHOP.name}, an independent homeware shop in ${SHOP.area}, UK.`,
    `Brand voice: ${VOICE.summary}`,
    "Rules:",
    ...VOICE.rules.map((r) => `- ${r}`),
    `- Never use these words: ${VOICE.banned.join(", ")}.`,
    "- Use only the facts given. Don't invent materials, origins, certifications, awards, sales figures or reviews.",
    "- Environmental and origin claims (recycled, natural, sustainable, handmade, made in a place) only when a fact or an evidenced claim says so, worded no more strongly than the evidence.",
    "- Always give the size and the care instructions.",
    "Record the draft with the write_description tool. The owner reviews it before anything is published.",
  ].join("\n")
}

export function userPrompt(p: Product): string {
  const f = p.facts
  return [
    `Product: ${p.title} (${p.productType})`,
    `Current description: ${p.description || "(none)"}`,
    "Facts:",
    `- Material: ${f.material}`,
    `- Size: ${f.dimensions}`,
    f.colour ? `- Colour: ${f.colour}` : "",
    `- Care: ${f.care}`,
    f.madeIn ? `- Made in: ${f.madeIn}` : "",
    f.madeBy ? `- Made by: ${f.madeBy}` : "",
    ...(f.details ?? []).map((d) => `- ${d}`),
    ...(f.claims ?? []).map((c) => `- Claim the shop can back up: "${c.claim}" (evidence: ${c.evidence})`),
  ]
    .filter(Boolean)
    .join("\n")
}

type Block = { type: string; name?: string; input?: unknown }
export interface MessagesClient {
  beta: { messages: { create(params: Record<string, unknown>): Promise<{ model?: string; content: Block[]; stop_reason: string | null }> } }
}

export class ClaudeError extends Error {}

export async function claudeProposal(p: Product, opts: { client?: MessagesClient; model?: string } = {}): Promise<{ proposal: Proposal; flags: ClaimFlag[] }> {
  const client: MessagesClient = opts.client ?? (new Anthropic({ timeout: 30_000, maxRetries: 1 }) as unknown as MessagesClient)
  const model = opts.model ?? claudeModel()
  let messages: Record<string, unknown>[] = [{ role: "user", content: userPrompt(p) }]
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.beta.messages.create({
      model,
      max_tokens: 1500,
      system: systemPrompt(),
      tools: [TOOL],
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages,
    })
    if (res.stop_reason === "refusal") throw new ClaudeError("Claude declined to write this description.")
    const use = res.content.find((b) => b.type === "tool_use" && b.name === TOOL.name)
    if (use) {
      const out = Out.parse(use.input)
      const proposal: Proposal = {
        productId: p.id,
        paragraphs: out.paragraphs.map((x) => x.trim()).filter(Boolean),
        bullets: out.bullets.map((x) => x.trim()).filter(Boolean),
        seoTitle: out.seo_title.slice(0, 70),
        seoDescription: out.seo_description.slice(0, 160),
        source: "claude",
        model: res.model ?? model,
        note: out.note_for_reviewer,
      }
      const flags = checkDescription(proposalText(proposal), p, { full: true, prose: proposal.paragraphs.join(" ") })
      return { proposal, flags }
    }
    messages = [...messages, { role: "assistant", content: res.content }, { role: "user", content: "Please record the draft with the write_description tool." }]
  }
  throw new ClaudeError("Claude didn't return a description.")
}
