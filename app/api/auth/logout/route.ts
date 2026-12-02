import { NextRequest, NextResponse } from 'next/server'
import { sessionCookieName } from '@/lib/auth'
import { getSessionFromRequest } from '@/lib/auth-server'
import { appendAuditEvent, clientIp } from '@/lib/audit-log.js'

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req)
  if (session) appendAuditEvent({ action: 'logout', actor: session.email, ip: clientIp(req.headers) })
  const res = NextResponse.json({ ok: true })
  res.cookies.delete(sessionCookieName())
  return res
}
