import { connection } from "next/server"
import { json } from "@/lib/guard"
import { switches } from "@/lib/switches"

/** What's switched on, read per request (not at build time). Never returns a secret. */
export async function GET() {
  await connection()
  return json(switches())
}
