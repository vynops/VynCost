import { NextRequest, NextResponse } from 'next/server'
import { getSessionFromRequest, requireRole } from '@/lib/auth-server'
import { installEnabled, installedRevision, isUpdateApprover } from '@/lib/release-approval'
import { readInstalledManifest } from '@/lib/update-files.js'
import { checkRelease } from '@/lib/update-source.js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Read-only: installed version, latest published release and the files it would change. */
export async function GET(req: NextRequest) {
  const deny = await requireRole(req, 'admin')
  if (deny) return deny
  const session = await getSessionFromRequest(req)
  const installed = installedRevision()
  let local = null
  let localError: string | null = null
  if (installed.source === 'manifest') {
    try {
      local = readInstalledManifest(process.cwd())
      if (!local) localError = 'release-version.json is missing; the running build cannot be verified.'
      else if (local.commit !== installed.commit) {
        localError = 'release-version.json does not match the running build; rebuild or restart before updating.'
        local = null
      }
    } catch (error) {
      localError = error instanceof Error ? error.message : 'Installed release metadata is invalid'
    }
  }
  const update = await checkRelease(installed, local)
  if (localError) update.baseline = { status: 'untrusted', message: localError }
  return NextResponse.json({
    installed,
    update,
    canApprove: isUpdateApprover(session),
    install: installEnabled(),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
