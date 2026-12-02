'use client'
import useSWR from 'swr'
import { useState } from 'react'
import { AlertTriangle, CheckCircle, Info, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'

type FileLists = { added: string[]; changed: string[]; deleted: string[] }
type ReleaseInfo = {
  installed: { tag: string | null; commit: string | null; date: string | null; dirty: boolean | null; source: string | null }
  update: {
    status: 'current' | 'available' | 'unknown' | 'unavailable' | 'error'
    message: string
    release: { tag: string; name: string | null; publishedAt: string | null; url: string | null } | null
    targetCommit: string | null
    targetDate: string | null
    files: FileLists | null
    filesComplete: boolean
    maintenance: string[]
    baseline: { status: 'trusted' | 'untrusted' | 'not-applicable'; message: string }
  }
  canApprove: boolean
  install: { enabled: boolean; reasons: string[] }
}
type UpdateStatus = { id: string; tag: string; commit: string; phase: string; message?: string; approvedBy?: string; updatedAt?: string }
type InstallState = { enabled: boolean; reasons: string[]; locked: boolean; status: UpdateStatus | null; fetchedAt: number }
type Verified = { tag: string; commit: string; files: { name: string; action: string }[]; verification: string; expiresInSeconds: number }

const PHASES: Record<string, string> = {
  queued: 'Queued — waiting for the update worker',
  checking: 'Revalidating release and files',
  stopping: 'Stopping the application',
  'backing-up': 'Backing up the current build and files',
  'replacing-files': 'Replacing changed application files',
  building: 'Building the application',
  starting: 'Restarting and health-checking',
  completed: 'Update completed',
  'rolling-back': 'Update failed — rolling back',
  'rolled-back': 'Update failed — previous version restored',
  failed: 'Update failed before any change — nothing was modified',
  'manual-recovery-required': 'Manual recovery required',
  recovered: 'Manually recovered',
}
const ACTIVE = ['queued', 'checking', 'stopping', 'backing-up', 'replacing-files', 'building', 'starting', 'rolling-back']

const json = async (url: string) => {
  const response = await fetch(url, { cache: 'no-store' })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Request failed (HTTP ${response.status})`)
  return data
}
const short = (commit?: string | null) => commit ? commit.slice(0, 12) : 'Unavailable'
const when = (date?: string | null) => date ? new Date(date).toLocaleString() : 'Unavailable'

function FileGroup({ label, files, tone }: { label: string; files: string[]; tone: string }) {
  if (!files.length) return null
  return (
    <details className="text-[11px]">
      <summary className={`cursor-pointer ${tone}`}>{label} ({files.length})</summary>
      <ul className="mt-1 max-h-40 overflow-y-auto space-y-0.5 pl-4 font-mono text-slate-400">
        {files.map(file => <li key={file} className="truncate" title={file}>{file}</li>)}
      </ul>
    </details>
  )
}

export default function AboutSection() {
  const { data: info, error: infoError, isValidating: checking, mutate: recheck } =
    useSWR<ReleaseInfo>('/api/settings/release', json, { revalidateOnFocus: false })
  const canApprove = info?.canApprove === true
  const { data: install, mutate: refreshInstall } = useSWR<InstallState>(canApprove ? '/api/settings/release/install' : null,
    async (url: string) => ({ ...(await json(url)), fetchedAt: Date.now() }), {
    refreshInterval: current => current?.status && ACTIVE.includes(current.status.phase) ? 3000 : 0,
  })
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState<Verified | null>(null)
  const [actionError, setActionError] = useState<{ message: string; reason?: string } | null>(null)
  const [password, setPassword] = useState('')
  const [approved, setApproved] = useState(false)
  const [installing, setInstalling] = useState(false)

  const update = info?.update
  const status = install?.status ?? null
  const active = Boolean(status && ACTIVE.includes(status.phase))
  const verifiable = canApprove && update?.status === 'available' && info?.installed.source === 'manifest' &&
    update.baseline.status === 'trusted' && update.maintenance.length === 0 && Boolean(update.targetCommit) && !install?.locked

  async function verify() {
    if (!update?.release || !update.targetCommit) return
    setVerifying(true)
    setVerified(null)
    setActionError(null)
    try {
      const response = await fetch('/api/settings/release/preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tag: update.release.tag, commit: update.targetCommit }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw Object.assign(new Error(data.error || 'Verification failed'), { reason: data.reason })
      setVerified(data)
    } catch (error) {
      setActionError({ message: error instanceof Error ? error.message : 'Verification failed', reason: (error as { reason?: string }).reason })
    } finally {
      setVerifying(false)
    }
  }

  async function installUpdate() {
    if (!verified) return
    setInstalling(true)
    setActionError(null)
    try {
      const response = await fetch('/api/settings/release/install', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tag: verified.tag, commit: verified.commit, verification: verified.verification, password }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw Object.assign(new Error(data.error || 'Installation could not be started'), { reason: data.reason ?? data.reasons?.join(' ') })
      setVerified(null)
      setPassword('')
      setApproved(false)
      await refreshInstall()
    } catch (error) {
      setActionError({ message: error instanceof Error ? error.message : 'Installation failed', reason: (error as { reason?: string }).reason })
    } finally {
      setInstalling(false)
    }
  }

  const statusTone = update?.status === 'current' ? 'text-green-400' : update?.status === 'available' ? 'text-orange-300'
    : update?.status === 'error' ? 'text-red-400' : 'text-amber-300'
  const statusTitle = update?.status === 'current' ? 'Up to date' : update?.status === 'available' ? 'Update available'
    : update?.status === 'error' ? 'Update check failed' : update?.status === 'unavailable' ? 'No release available' : 'Update status unknown'

  return (
    <section className="bg-[#111827] border border-slate-800/60 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Info size={14} className="text-orange-400" />
          <h2 className="text-sm font-bold text-white">About &amp; Updates</h2>
        </div>
        <button onClick={() => { setVerified(null); setActionError(null); void recheck() }} disabled={checking || verifying || installing || active}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700 text-xs text-slate-300 hover:border-orange-500/40 disabled:opacity-50">
          {checking ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Check for updates
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Installed version', value: info?.installed.tag || (info?.installed.source === 'git' ? 'Git checkout' : 'Unavailable') },
          { label: 'Installed commit', value: short(info?.installed.commit) },
          { label: 'Commit date', value: info?.installed.date ? new Date(info.installed.date).toLocaleDateString() : 'Unavailable' },
          { label: 'Source', value: info?.installed.source === 'manifest' ? 'Release package' : info?.installed.source === 'git' ? 'Git checkout' : 'Unknown' },
        ].map(item => (
          <div key={item.label} className="bg-slate-900/60 rounded-xl px-3 py-2">
            <div className="text-[10px] text-slate-500">{item.label}</div>
            <div className="text-xs font-mono text-white mt-0.5 truncate" title={item.value}>{item.value}</div>
          </div>
        ))}
      </div>
      {info?.installed.dirty && <p className="text-[11px] text-amber-400">The build was made from a Git checkout with uncommitted tracked changes.</p>}
      {infoError && <p className="text-xs text-red-400">Unable to check for updates: {infoError.message}</p>}
      {!info && !infoError && <p className="text-xs text-slate-500 flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Checking the latest release…</p>}

      {update && (
        <div className="space-y-3 border-t border-slate-800 pt-4">
          <div className={`text-xs font-bold ${statusTone}`}>{statusTitle}</div>
          <p className="text-[11px] text-slate-400">{update.message}</p>
          {update.release && (
            <div className="text-[11px] text-slate-500">
              Latest release: <span className="font-mono text-slate-300">{update.release.name || update.release.tag}</span>
              {' '}({update.release.tag}, published {when(update.release.publishedAt)}){update.targetCommit && <> · commit <span className="font-mono">{short(update.targetCommit)}</span></>}
              {update.targetDate && <> · committed {when(update.targetDate)}</>}
              {update.release.url && <> · <a href={update.release.url} target="_blank" rel="noreferrer" className="text-orange-400 hover:underline">release notes</a></>}
            </div>
          )}
          <div className={`flex items-start gap-1.5 text-[11px] ${update.baseline.status === 'trusted' ? 'text-green-400' : 'text-amber-300'}`}>
            {update.baseline.status === 'trusted' ? <ShieldCheck size={12} className="mt-0.5 shrink-0" /> : <AlertTriangle size={12} className="mt-0.5 shrink-0" />}
            <span>Release baseline: {update.baseline.status === 'trusted' ? 'trusted' : update.baseline.status === 'untrusted' ? 'not trusted' : 'not applicable'} — {update.baseline.message}</span>
          </div>
          {update.files && (
            <div className="space-y-1">
              <FileGroup label="Added" files={update.files.added} tone="text-green-400" />
              <FileGroup label="Changed" files={update.files.changed} tone="text-blue-300" />
              <FileGroup label="Deleted" files={update.files.deleted} tone="text-red-400" />
            </div>
          )}
          {update.maintenance.length > 0 && (
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl px-3 py-2">
              <div className="text-[11px] font-bold text-amber-300 mb-1">Requires separate maintenance — automatic installation is blocked</div>
              <ul className="list-disc pl-4 text-[11px] text-amber-200/80 space-y-0.5">
                {update.maintenance.map(reason => <li key={reason}>{reason}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}

      {info && !canApprove && (
        <p className="text-[11px] text-slate-500">
          Only the designated super-admin can verify or install updates. If none is designated, a server operator can designate an existing admin after stopping VynCost with{' '}
          <code className="font-mono">node scripts/designate-super-admin.mjs &lt;admin-email&gt; --confirm-app-stopped</code>.
        </p>
      )}

      {canApprove && (
        <div className="space-y-3 border-t border-slate-800 pt-4">
          <div className="text-xs font-bold text-white">Installation</div>
          {install && !install.enabled && (
            <ul className="list-disc pl-4 text-[11px] text-slate-500 space-y-0.5">
              {install.reasons.map(reason => <li key={reason}>{reason}</li>)}
            </ul>
          )}
          {status && (
            <div className={`rounded-xl px-3 py-2 text-[11px] border ${status.phase === 'completed' ? 'border-green-500/20 bg-green-500/5 text-green-300'
              : status.phase === 'manual-recovery-required' ? 'border-red-500/30 bg-red-500/5 text-red-300'
              : active ? 'border-blue-500/20 bg-blue-500/5 text-blue-300' : 'border-amber-500/20 bg-amber-500/5 text-amber-300'}`}>
              <div className="flex items-center gap-1.5 font-bold">
                {active ? <Loader2 size={12} className="animate-spin" /> : status.phase === 'completed' ? <CheckCircle size={12} /> : <AlertTriangle size={12} />}
                {PHASES[status.phase] || `Unknown update status (${status.phase})`}: {status.tag} ({short(status.commit)})
              </div>
              {status.message && <pre className="mt-1 whitespace-pre-wrap font-mono text-[10px] opacity-80 max-h-40 overflow-y-auto">{status.message}</pre>}
              <div className="mt-1 opacity-70">{status.approvedBy && `Approved by ${status.approvedBy} · `}Updated {when(status.updatedAt)}</div>
              {status.phase === 'queued' && status.updatedAt && install && install.fetchedAt - new Date(status.updatedAt).getTime() > 120000 && (
                <div className="mt-1">The worker has not started after 2 minutes. Check PM2 and the server log; manual review is required.</div>
              )}
              {status.phase === 'manual-recovery-required' && (
                <div className="mt-1">Installation is locked. Follow the manual recovery steps in the README (scripts/update-recover.js).</div>
              )}
            </div>
          )}
          {update?.status === 'available' && (
            <button onClick={() => void verify()} disabled={!verifiable || verifying || installing || active}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-orange-500/40 text-xs text-orange-300 hover:bg-orange-500/10 disabled:opacity-50">
              {verifying ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />} Verify update (read-only)
            </button>
          )}
          {actionError && (
            <div className="text-[11px] text-red-400">
              {actionError.message}{actionError.reason && <pre className="mt-1 whitespace-pre-wrap font-mono text-[10px] text-red-300/80">{actionError.reason}</pre>}
            </div>
          )}
          {verified && (
            <div className="space-y-3 bg-slate-900/60 rounded-xl px-3 py-3">
              <div className="text-[11px] text-green-400">
                Verified {verified.tag} ({short(verified.commit)}): {verified.files.length} file(s) will change. Verification expires in {Math.round(verified.expiresInSeconds / 60)} minutes.
              </div>
              <ul className="max-h-40 overflow-y-auto text-[11px] font-mono text-slate-400 space-y-0.5">
                {verified.files.map(file => <li key={file.name} className="truncate" title={file.name}><span className="text-slate-500">{file.action}</span> {file.name}</li>)}
              </ul>
              {install?.enabled ? (
                <div className="space-y-2">
                  <label className="flex items-start gap-2 text-[11px] text-slate-300">
                    <input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)} className="mt-0.5" />
                    I approve installing {verified.tag}. The application will stop, rebuild and restart, and may be unavailable for several minutes.
                  </label>
                  <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Confirm your password" autoComplete="current-password"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-orange-500/60" />
                  <button onClick={() => void installUpdate()} disabled={!approved || !password || installing || active}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-white text-xs font-bold">
                    {installing && <Loader2 size={12} className="animate-spin" />} Approve and install
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">Verification only: automatic installation is not enabled on this server.</p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
