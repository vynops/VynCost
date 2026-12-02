import { NextRequest, NextResponse } from 'next/server'
import { listAccounts, addAccount, sanitize } from '@/lib/account-store'
import { requireRole, getSessionFromRequest } from '@/lib/auth-server'
import { appendAuditEvent, clientIp } from '@/lib/audit-log.js'

export async function GET() {
  const accounts = listAccounts().map(sanitize)
  return NextResponse.json(accounts)
}

export async function POST(req: NextRequest) {
  const deny = await requireRole(req, 'admin')
  if (deny) return deny

  const body = await req.json()
  const account = addAccount({ ...body, currency: body.currency || 'USD' })
  const session = await getSessionFromRequest(req)
  appendAuditEvent({
    action: 'account-create', actor: session?.email, target: `${account.name} (${account.id})`,
    ip: clientIp(req.headers), details: { provider: account.provider },
  })
  return NextResponse.json(sanitize(account), { status: 201 })
}
