import Link from "next/link"

export default function NotFound() {
  return (
    <div className="wrap grid gap-3 py-16" style={{ maxWidth: "40rem" }}>
      <p className="eyebrow m-0">404</p>
      <h1 className="m-0 text-3xl font-bold">That page isn&apos;t on the roll</h1>
      <p className="m-0 muted">The link may be old or mistyped.</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary">
          Go to the home page
        </Link>
        <Link href="/descriptions" className="btn btn-outline">
          Open the demo
        </Link>
      </div>
    </div>
  )
}
