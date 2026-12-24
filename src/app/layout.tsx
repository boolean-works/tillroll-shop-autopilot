import type { Metadata, Viewport } from "next"
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google"
import "./globals.css"
import { Footer } from "@/components/footer"
import { Header } from "@/components/header"
import { SITE } from "@/lib/site"

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap", weight: ["600", "700", "800"] })
const sans = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" })
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jbmono", display: "swap", weight: ["400", "500"] })

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Tillroll: product copy, stock sync and basket reminders for a small Shopify shop", template: "%s · Tillroll" },
  description:
    "Tillroll is an embedded Shopify app for small shops: product descriptions in the brand voice with a diff to approve, stock synced with a second channel under clear conflict rules, low-stock alerts, and basket reminders sent only with consent.",
  openGraph: { type: "website", siteName: "Tillroll", url: SITE, images: [{ url: "/og.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image" },
}

export const viewport: Viewport = { themeColor: "#1f5f4a" }

/** Inside the Shopify admin (a build with SHOPIFY_API_KEY set), App Bridge loads first, as Shopify asks. */
const embeddedKey = process.env.SHOPIFY_API_KEY

const FALLBACK = `setTimeout(function(){if(!window.customElements||!customElements.get("s-section")){document.documentElement.classList.add("no-polaris")}},6000)`

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`p-partial-theme-admin-next ${display.variable} ${sans.variable} ${mono.variable}`}>
      <head>
        <link rel="preconnect" href="https://cdn.shopify.com" crossOrigin="" />
        {embeddedKey ? (
          <>
            <meta name="shopify-api-key" content={embeddedKey} />
            {/* eslint-disable-next-line @next/next/no-sync-scripts */}
            <script src="https://cdn.shopify.com/shopifycloud/app-bridge.js" />
          </>
        ) : null}
        <script src="https://cdn.shopify.com/shopifycloud/polaris-2.js" defer />
        <script dangerouslySetInnerHTML={{ __html: FALLBACK }} />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <div className="flex min-h-dvh flex-col">
          <Header />
          <main id="main" className="min-h-screen flex-1">
            {children}
          </main>
          <Footer />
        </div>
      </body>
    </html>
  )
}
