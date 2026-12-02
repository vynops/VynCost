import { NextRequest, NextResponse } from 'next/server'
import { getAccount, updateAccount, deleteAccount, sanitize } from '@/lib/account-store'
import { requireRole, getSessionFromRequest } from '@/lib/auth-server'
import { appendAuditEvent, clientIp } from '@/lib/audit-log.js'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const account = getAccount(id)
  if (!account) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(sanitize(account))
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const deny = await requireRole(req, 'admin')
  if (deny) return deny

  const { id } = await params
  const body = await req.json()
  // Strip blank secret fields so existing stored values are not overwritten when
  // the edit form omits them (secrets are never returned to the client).
  const SECRET_FIELDS = ['awsSecretAccessKey', 'gcpServiceAccountJson', 'azureClientSecret', 'ociPrivateKey']
  for (const f of SECRET_FIELDS) {
    if (f in body && !body[f]) delete body[f]
  }
  const updated = updateAccount(id, body)
  if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const session = await getSessionFromRequest(req)
  appendAuditEvent({
    action: 'account-update', actor: session?.email, target: `${updated.name} (${updated.id})`,
    ip: clientIp(req.headers), details: { fields: Object.keys(body) },
  })
  return NextResponse.json(sanitize(updated))
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const deny = await requireRole(_req, 'admin')
  if (deny) return deny

  const { id } = await params
  const existing = getAccount(id)
  const ok = deleteAccount(id)
  if (!ok) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const session = await getSessionFromRequest(_req)
  appendAuditEvent({
    action: 'account-delete', actor: session?.email, target: existing ? `${existing.name} (${id})` : id,
    ip: clientIp(_req.headers), details: existing ? { provider: existing.provider } : undefined,
  })
  return NextResponse.json({ ok: true })
}

