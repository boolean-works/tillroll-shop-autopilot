import type { Metadata } from "next"
import { PageIntro } from "@/components/page-intro"
import { WebhookTester } from "@/components/webhook-tester"

export const metadata: Metadata = {
  title: "Webhooks and customer data requests",
  description: "How Tillroll checks Shopify webhook signatures, ignores retries, and handles the three mandatory privacy webhooks, with a sandbox tester.",
}

export default function Page() {
  return (
    <>
      <PageIntro eyebrow="Webhooks" title="Every Shopify webhook is signature-checked, and customer data requests are handled">
        <p className="m-0">
          Shopify signs each webhook with the app&apos;s secret. Tillroll checks that signature against the raw body before reading anything, answers
          a bad one with 401, ignores retries it has already handled, and acts on the three privacy webhooks every Shopify app must support.
        </p>
      </PageIntro>
      <div className="wrap stack">
        <s-section heading="What happens to each delivery">
          <s-ordered-list>
            <s-list-item>No secret configured: answered 503, nothing read.</s-list-item>
            <s-list-item>HMAC-SHA256 of the raw bytes, base64, compared in constant time with X-Shopify-Hmac-Sha256. The previous secret is tried too during a rotation. No match: 401.</s-list-item>
            <s-list-item>The body must be a JSON object, or it is a 401 as well.</s-list-item>
            <s-list-item>X-Shopify-Webhook-Id already seen: answered 200 and ignored, because Shopify retries up to 8 times over 4 hours.</s-list-item>
            <s-list-item>Then the topic. Shopify wants a 2xx within 5 seconds, so the work is small.</s-list-item>
          </s-ordered-list>
        </s-section>
        <s-section heading="The three privacy webhooks">
          <s-stack gap="base">
            <s-paragraph>Tillroll keeps very little: the reminder messages it sent and the checkouts they were about. Customer consent stays in Shopify.</s-paragraph>
            <s-unordered-list>
              <s-list-item>customers/data_request: collects what Tillroll holds about that customer (checkouts, WhatsApp consent record, messages sent) for the merchant to pass on.</s-list-item>
              <s-list-item>customers/redact: deletes that customer&apos;s checkouts and message records. Shopify sends it some days after the request.</s-list-item>
              <s-list-item>shop/redact: deletes everything held for the shop. Shopify sends it 48 hours after the app is uninstalled.</s-list-item>
              <s-list-item>Each is acknowledged at once and must be completed within 30 days, unless the law requires keeping the data.</s-list-item>
            </s-unordered-list>
          </s-stack>
        </s-section>
        <WebhookTester />
      </div>
    </>
  )
}
