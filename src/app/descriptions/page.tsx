import type { Metadata } from "next"
import { DescriptionsApp } from "@/components/descriptions-app"
import { PageIntro } from "@/components/page-intro"

export const metadata: Metadata = {
  title: "Product descriptions, checked and approved",
  description: "Draft product descriptions in the shop's brand voice, compare them word by word with today's copy, fix flagged claims, and approve before anything is published.",
}

export default function Page() {
  return (
    <>
      <PageIntro eyebrow="Descriptions" title="New product copy in the shop's voice, and nothing goes live until you approve it">
        <p className="m-0">
          Pick the products that need work. Tillroll drafts each description from the product facts, shows you exactly what changes, and flags any claim
          the facts don&apos;t back, such as &ldquo;eco-friendly&rdquo; or &ldquo;handmade&rdquo;. You edit, approve and publish. It never publishes on its own.
        </p>
      </PageIntro>
      <DescriptionsApp />
    </>
  )
}
