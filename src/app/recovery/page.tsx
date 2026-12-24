import type { Metadata } from "next"
import { PageIntro } from "@/components/page-intro"
import { RecoveryApp } from "@/components/recovery-app"

export const metadata: Metadata = {
  title: "Basket reminders, only with consent",
  description: "Abandoned-checkout reminders by email and WhatsApp, each checked against the customer's consent in Shopify, with quiet hours, a daily cap and a 72-hour stop.",
}

export default function Page() {
  return (
    <>
      <PageIntro eyebrow="Basket reminders" title="Reminders for abandoned baskets, sent only to people who said yes">
        <p className="m-0">
          Each reminder checks the customer&apos;s consent for that channel in Shopify first. WhatsApp uses an approved template and only for customers
          who opted in. No messages at night, no more than one a day, and none once the order is placed.
        </p>
      </PageIntro>
      <RecoveryApp />
    </>
  )
}
