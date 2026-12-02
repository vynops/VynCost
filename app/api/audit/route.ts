import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth-server'
import { readAuditEvents } from '@/lib/audit-log.js'

export const dynamic = 'force-dynamic'

// GET /api/audit?limit=500 — newest events first (admin only)
export async function GET(req: NextRequest) {
  const deny = await requireRole(req, 'admin')
  if (deny) return deny
  const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get('limit')) || 500, 1), 2000)
  return NextResponse.json({ events: readAuditEvents(limit) })
}
