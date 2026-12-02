import { NextRequest, NextResponse } from 'next/server'
import { createSession, sessionCookieName } from '@/lib/auth'
import { findUserByEmail, verifyPassword, touchLastLogin } from '@/lib/user-store'
import { appendAuditEvent, clientIp } from '@/lib/audit-log.js'

export async function POST(req: NextRequest) {
  const { email, password } = await req.json()
  if (!email || !password) {
    return NextResponse.json({ error: 'Missing credentials' }, { status: 400 })
  }

  const user = findUserByEmail(email)
  if (!user || user.active === false || !verifyPassword(password, user.passwordHash)) {
    appendAuditEvent({ action: 'login', actor: String(email), outcome: 'failure', ip: clientIp(req.headers) })
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
  }

  touchLastLogin(user.id)
  appendAuditEvent({ action: 'login', actor: user.email, ip: clientIp(req.headers) })

  const mustChangePassword = user.mustChangePassword === true
  const token = await createSession({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mustChangePassword,
  })
  const res = NextResponse.json({ ok: true, role: user.role, name: user.name, mustChangePassword })
  res.cookies.set(sessionCookieName(), token, {
    httpOnly: true, sameSite: 'lax', path: '/',
    maxAge: 60 * 60 * 24 * 7,
    secure: process.env.NODE_ENV === 'production',
  })
  return res
}
