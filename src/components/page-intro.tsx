import type { ReactNode } from "react"

/** Plain HTML (not Polaris) so the heading paints at once, before Shopify's script arrives. */
export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div className="wrap grid gap-3 pt-8 pb-6 sm:pt-12">
      <p className="eyebrow m-0">{eyebrow}</p>
      <h1 className="m-0 max-w-4xl text-3xl font-bold sm:text-4xl">{title}</h1>
      {children ? <div className="grid max-w-3xl gap-2 text-[1.05rem] leading-relaxed muted">{children}</div> : null}
    </div>
  )
}
