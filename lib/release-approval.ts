import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getSessionFromRequest } from '@/lib/auth-server'
import type { SessionPayload } from '@/lib/auth'
import { findSuperAdmin } from '@/lib/user-store'

const TAG = /^[a-z0-9._-]{1,128}$/i
const COMMIT = /^[a-f0-9]{40}$/i
export const VERIFICATION_TTL_MS = 15 * 60 * 1000

export function installedRevision() {
  const dirty = process.env.VYNCOST_BUILD_DIRTY
  return {
    tag: process.env.VYNCOST_BUILD_TAG || null,
    commit: process.env.VYNCOST_BUILD_COMMIT || null,
    date: process.env.VYNCOST_BUILD_COMMIT_DATE || null,
    dirty: dirty === 'true' ? true : dirty === 'false' ? false : null,
    source: process.env.VYNCOST_BUILD_SOURCE || null,
  }
}

export function isUpdateApprover(session: SessionPayload | null): boolean {
  if (!session || session.role !== 'admin' || session.mustChangePassword) return false
  const superAdmin = findSuperAdmin()
  return Boolean(superAdmin && superAdmin.id === session.id && !superAdmin.mustChangePassword)
}

export async function requireUpdateApprover(req: NextRequest): Promise<{ session: SessionPayload } | { deny: NextResponse }> {
  const session = await getSessionFromRequest(req)
  if (!session) return { deny: NextResponse.json({ error: 'Unauthenticated' }, { status: 401 }) }
  if (!isUpdateApprover(session)) {
    return { deny: NextResponse.json({ error: 'Super-admin access is required to verify or install updates.' }, { status: 403 }) }
  }
  return { session }
}

export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return false
  try {
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host')
    return Boolean(host) && new URL(origin).host === host
  } catch {
    return false
  }
}

export function parseReleaseIdentity(body: unknown): { tag: string; commit: string } | null {
  if (!body || typeof body !== 'object') return null
  const { tag, commit } = body as Record<string, unknown>
  if (typeof tag !== 'string' || !TAG.test(tag) || typeof commit !== 'string' || !COMMIT.test(commit)) return null
  return { tag, commit: commit.toLowerCase() }
}

export function installEnabled(): { enabled: boolean; reasons: string[] } {
  const reasons: string[] = []
  const revision = installedRevision()
  if (process.env.VYNCOST_UPDATES_ENABLED !== 'true') reasons.push('Installation is disabled (VYNCOST_UPDATES_ENABLED is not "true").')
  if (process.platform === 'win32') reasons.push('Installation is only supported on Linux.')
  if (process.env.NODE_ENV !== 'production') reasons.push('Installation requires a production build.')
  if (revision.source !== 'manifest' || !revision.commit) reasons.push('Installation requires a release-package installation with release-version.json.')
  if (!/^\d+$/.test(process.env.pm_id || '')) reasons.push('Installation requires the application to run under PM2.')
  const superAdmin = findSuperAdmin()
  if (!superAdmin) reasons.push('Exactly one active super-admin must be designated.')
  else if (superAdmin.mustChangePassword) reasons.push('The super-admin must change their initial password.')
  return { enabled: reasons.length === 0, reasons }
}

function secret(): Buffer {
  const configured = process.env.VYNCOST_SECRET
  if (!configured || Buffer.byteLength(configured) < 32) {
    if (process.env.NODE_ENV === 'production') throw new Error('VYNCOST_SECRET must be configured with at least 32 bytes')
    return Buffer.from('dev-secret-change-in-production:update-verification')
  }
  return Buffer.from(`${configured}:update-verification`)
}

export interface Verification {
  tag: string
  commit: string
  baseCommit: string
  userId: string
  files: number
  expiresAt: number
}

/** Signed proof that the read-only verification succeeded for this user, release and baseline. */
export function signVerification(value: Verification): string {
  const payload = Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${payload}.${createHmac('sha256', secret()).update(payload).digest('base64url')}`
}

export function readVerification(token: unknown): Verification | null {
  if (typeof token !== 'string' || token.length > 4096) return null
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  const expected = createHmac('sha256', secret()).update(payload).digest()
  const actual = Buffer.from(signature, 'base64url')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
  try {
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Verification
    return value.expiresAt > Date.now() ? value : null
  } catch {
    return null
  }
}
