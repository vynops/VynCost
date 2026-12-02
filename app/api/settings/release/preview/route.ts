import { NextRequest, NextResponse } from 'next/server'
import {
  VERIFICATION_TTL_MS, installedRevision, isSameOrigin, parseReleaseIdentity, requireUpdateApprover, signVerification,
} from '@/lib/release-approval'
import { prepareUpdate, readInstalledManifest } from '@/lib/update-files.js'
import { appendAudit, isLocked } from '@/lib/update-job.js'
import { loadApprovedRelease } from '@/lib/update-source.js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Read-only verification: revalidates the release and plans the change without touching files. */
export async function POST(req: NextRequest) {
  const auth = await requireUpdateApprover(req)
  if ('deny' in auth) return auth.deny
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  const identity = parseReleaseIdentity(await req.json().catch(() => null))
  if (!identity) return NextResponse.json({ error: 'Invalid release identity.' }, { status: 400 })
  const installed = installedRevision()
  if (installed.source !== 'manifest' || !installed.commit) {
    return NextResponse.json({ error: 'Verification requires a release-package installation with release-version.json.' }, { status: 409 })
  }
  const root = process.cwd()
  try {
    if (isLocked(root)) throw new Error('An update is already active or requires manual recovery')
    const base = readInstalledManifest(root)
    if (!base || base.commit !== installed.commit) throw new Error('Installed release metadata does not match the running build')
    const release = await loadApprovedRelease(base, identity.tag, identity.commit)
    const plan = await prepareUpdate(root, base, release.manifest, release.release.body, release.readFile)
    const files = plan.changes.map((change: { name: string; before: object | null; after: object | null }) => ({
      name: change.name,
      action: !change.before ? 'add' : !change.after ? 'delete' : 'replace',
    }))
    appendAudit(root, { action: 'update-verified', user: auth.session.email, tag: identity.tag, commit: identity.commit, baseCommit: base.commit })
    const verification = signVerification({
      ...identity, baseCommit: base.commit, userId: auth.session.id, files: files.length, expiresAt: Date.now() + VERIFICATION_TTL_MS,
    })
    return NextResponse.json({ ...identity, files, verification, expiresInSeconds: VERIFICATION_TTL_MS / 1000 }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('[release-verify]', error)
    const reason = error instanceof Error ? error.message : 'Unknown verification failure'
    const conflicts = (error as { conflicts?: string[] }).conflicts
    return NextResponse.json({ error: 'Verification failed. No files were changed.', reason, conflicts }, { status: 409 })
  }
}
