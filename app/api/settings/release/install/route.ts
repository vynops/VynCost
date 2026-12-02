import { NextRequest, NextResponse } from 'next/server'
import {
  installEnabled, installedRevision, isSameOrigin, parseReleaseIdentity, readVerification, requireUpdateApprover,
} from '@/lib/release-approval'
import { findUserById, verifyPassword } from '@/lib/user-store'
import { appendAudit, isLocked, readStatus, startJob } from '@/lib/update-job.js'
import { applicationPort } from '@/lib/update-pm2.js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const auth = await requireUpdateApprover(req)
  if ('deny' in auth) return auth.deny
  try {
    const root = process.cwd()
    return NextResponse.json({ ...installEnabled(), locked: isLocked(root), status: readStatus(root) }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('[update-status]', error)
    return NextResponse.json({ error: 'Unable to read update status. Check the server log.' }, { status: 503 })
  }
}

/** Explicit approval: requires a fresh verification by the same approver and password re-entry. */
export async function POST(req: NextRequest) {
  const auth = await requireUpdateApprover(req)
  if ('deny' in auth) return auth.deny
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  const { enabled, reasons } = installEnabled()
  if (!enabled) return NextResponse.json({ error: 'Automatic installation is not enabled.', reasons }, { status: 503 })
  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  const identity = parseReleaseIdentity(body)
  if (!body || !identity) return NextResponse.json({ error: 'Invalid release identity.' }, { status: 400 })
  const installed = installedRevision()
  const verification = readVerification(body.verification)
  if (!verification || verification.userId !== auth.session.id || verification.tag !== identity.tag ||
      verification.commit !== identity.commit || verification.baseCommit !== installed.commit) {
    return NextResponse.json({ error: 'A current verification of this release by you is required before installation.' }, { status: 409 })
  }
  const user = findUserById(auth.session.id)
  if (!user || typeof body.password !== 'string' || !body.password || !verifyPassword(body.password, user.passwordHash)) {
    return NextResponse.json({ error: 'Password confirmation failed.' }, { status: 403 })
  }
  const root = process.cwd()
  const appName = process.env.name || ''
  const appId = Number(process.env.pm_id)
  const port = applicationPort(root)
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(appName) || !Number.isSafeInteger(appId) || !Number.isSafeInteger(port) || port < 1 || port > 65535) {
    return NextResponse.json({ error: 'Invalid application process configuration.' }, { status: 503 })
  }
  if (isLocked(root)) return NextResponse.json({ error: 'An update is already active or requires manual recovery.' }, { status: 409 })
  try {
    appendAudit(root, { action: 'update-approved', user: auth.session.email, tag: identity.tag, commit: identity.commit, baseCommit: installed.commit })
    const status = startJob(root, {
      ...identity, baseCommit: installed.commit, approvedBy: auth.session.email, appName, appId, approvedPid: process.pid, port,
    })
    return NextResponse.json({ status }, { status: 202, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[update-start]', error)
    return NextResponse.json({
      error: 'Unable to confirm update startup. Check update status and the server log before trying again.',
      reason: error instanceof Error ? error.message : undefined,
    }, { status: 409 })
  }
}
