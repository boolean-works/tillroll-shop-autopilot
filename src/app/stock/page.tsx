import type { Metadata } from "next"
import { PageIntro } from "@/components/page-intro"
import { StockApp } from "@/components/stock-app"

export const metadata: Metadata = {
  title: "Stock sync with a second channel",
  description: "Keep Shopify and a market stall's stock sheet in step: one-sided sales copied across, sales on both sides merged, and oversells, likely typos and double deliveries held for a person.",
}

export default function Page() {
  return (
    <>
      <PageIntro eyebrow="Stock sync" title="Shopify and the market stall sell from the same shelf. Tillroll keeps the counts honest">
        <p className="m-0">
          Tillroll compares both sides with the last count they agreed on. A sale on one side is copied across, sales on both sides are added together,
          and anything that looks wrong (an oversell, a jump big enough to be a typo, a delivery entered twice) waits for you.
        </p>
      </PageIntro>
      <StockApp />
    </>
  )
}
