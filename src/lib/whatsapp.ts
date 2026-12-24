import type { WhatsAppPreview } from "@/engine/recovery"

/**
 * WhatsApp Cloud API template sends (unverified: needs a Meta WhatsApp Business account, a phone number and an approved
 * MARKETING template named basket_reminder). Off unless WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set, only
 * reachable with the admin token, and only for customers whose Shopify WhatsApp marketing consent is SUBSCRIBED.
 */
type Fetch = typeof fetch
export const GRAPH_VERSION = () => process.env.WHATSAPP_GRAPH_VERSION || "v27.0"
export const whatsappEnabled = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID)

export function templateBody(msg: WhatsAppPreview) {
  return {
    messaging_product: "whatsapp",
    to: msg.to.replace(/[^\d]/g, ""),
    type: "template",
    template: {
      name: msg.template,
      language: { code: msg.language },
      components: [{ type: "body", parameters: msg.params.map((text) => ({ type: "text", text })) }],
    },
  }
}

export async function sendTemplate(msg: WhatsAppPreview, f: Fetch = fetch): Promise<{ id: string }> {
  const res = await f(`https://graph.facebook.com/${GRAPH_VERSION()}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(templateBody(msg)),
  })
  if (!res.ok) throw new Error(`WhatsApp send failed (${res.status})`)
  const j = (await res.json()) as { messages?: { id: string }[] }
  return { id: j.messages?.[0]?.id ?? "" }
}
