"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { NAV } from "@/lib/site"
import { LogoMark } from "./logo"

export function Header() {
  const path = usePathname()
  return (
    <header className="site-header">
      <div className="wrap flex flex-wrap items-center gap-x-6 gap-y-1 py-2">
        <Link href="/" className="flex min-h-11 items-center gap-2 no-underline" style={{ color: "#1b1c19" }}>
          <span className="inline-grid size-8 place-items-center rounded-lg bg-sea text-white">
            <LogoMark />
          </span>
          <span className="font-display text-xl font-bold tracking-tight">Tillroll</span>
          <span className="pill">Sandbox demo</span>
        </Link>
        <nav aria-label="Main" className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          <ul className="nav-strip m-0 list-none p-0">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="nav-link" aria-current={path === n.href || path.startsWith(`${n.href}/`) ? "page" : undefined}>
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  )
}
