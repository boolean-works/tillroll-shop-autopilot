import Link from "next/link"
import { CHECKED } from "@/lib/site"

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-[#f1f0ea]">
      <div className="wrap grid gap-2 py-8 text-sm muted">
        <p className="m-0">
          Tillroll is a Boolean Works product · <a href="https://booleanworks.com">booleanworks.com</a>
        </p>
        <p className="m-0">
          Business details shown are sample content. Pebble &amp; Plinth, its products, stock figures and customers are fictional. Tillroll is not made
          or endorsed by Shopify; the interface uses Shopify&apos;s Polaris web components, loaded from Shopify&apos;s CDN.{" "}
          <Link href="/how-it-works#sources">Sources checked {CHECKED}</Link>.
        </p>
      </div>
    </footer>
  )
}
