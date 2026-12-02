import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { readActiveJob } from '@/lib/update-job.js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Answers only the active update worker, which holds the per-update token. */
export function GET(request: Request) {
  const token = request.headers.get('x-vyncost-update-token')
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return new Response(null, { status: 404 })
  try {
    const job = readActiveJob(process.cwd())
    if (!job || typeof job.healthToken !== 'string' || !/^[a-f0-9]{64}$/.test(job.healthToken) ||
        !timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(job.healthToken, 'hex'))) {
      return new Response(null, { status: 404 })
    }
    return NextResponse.json({ pid: process.pid, commit: process.env.VYNCOST_BUILD_COMMIT || null }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('[update-health]', error)
    return new Response(null, { status: 404 })
  }
}
