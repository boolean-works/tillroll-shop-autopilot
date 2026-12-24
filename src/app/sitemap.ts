import type { MetadataRoute } from "next"
import { NAV, SITE } from "@/lib/site"

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", ...NAV.map((n) => n.href)].map((p) => ({ url: `${SITE}${p}`, changeFrequency: "monthly", priority: p === "" ? 1 : 0.7 }))
}
