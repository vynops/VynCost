'use client'
import useSWR from 'swr'
import { useMemo, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'

type AuditEvent = {
  ts: string
  action: string
  actor: string
  target?: string
  outcome: 'success' | 'failure'
  ip?: string
  details?: Record<string, unknown>
}

const CATEGORIES: Record<string, string> = {
  all: 'All events',
  auth: 'Authentication',
  user: 'Users',
  account: 'Cloud accounts',
  settings: 'Settings',
  update: 'Updates',
}

function category(action: string) {
  if (['login', 'logout', 'password-change'].includes(action)) return 'auth'
  return action.split('-')[0]
}

function describeDetails(details?: Record<string, unknown>) {
  if (!details) return ''
  return Object.entries(details)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ')
}

const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Request failed (${res.status})`)
  return res.json() as Promise<{ events: AuditEvent[] }>
}

export default function AuditLogSection() {
  const { data, error, isLoading, isValidating, mutate } = useSWR('/api/audit?limit=1000', fetcher)
  const [filter, setFilter] = useState('all')
  const [failuresOnly, setFailuresOnly] = useState(false)
  const [query, setQuery] = useState('')

  const events = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data?.events || []).filter(e =>
      (filter === 'all' || category(e.action) === filter) &&
      (!failuresOnly || e.outcome === 'failure') &&
      (!q || [e.action, e.actor, e.target, e.ip].some(v => v?.toLowerCase().includes(q))))
  }, [data, filter, failuresOnly, query])

  return (
    <section className="bg-[#111827] border border-slate-800/60 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div>
          <h2 className="text-sm font-bold text-white">Audit Log</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Sign-ins, user, cloud-account, settings and update actions. Secrets and setting values are never recorded.
          </p>
        </div>
        <button onClick={() => mutate()} disabled={isValidating}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50">
          <RefreshCw size={12} className={isValidating ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Event category"
          className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200">
          {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search user, target, IP…" aria-label="Search events"
          className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 placeholder:text-slate-600" />
        <label className="flex items-center gap-1.5 text-xs text-slate-400">
          <input type="checkbox" checked={failuresOnly} onChange={e => setFailuresOnly(e.target.checked)} /> Failures only
        </label>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500 py-6 justify-center"><Loader2 size={14} className="animate-spin" /> Loading…</div>
      ) : error ? (
        <div className="text-xs text-red-400 py-4">Unable to load the audit log: {error.message}</div>
      ) : events.length === 0 ? (
        <div className="text-xs text-slate-500 py-6 text-center">No matching events.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-800">
                <th className="py-2 pr-3 font-medium">Time</th>
                <th className="py-2 pr-3 font-medium">Action</th>
                <th className="py-2 pr-3 font-medium">User</th>
                <th className="py-2 pr-3 font-medium">Target</th>
                <th className="py-2 pr-3 font-medium">Result</th>
                <th className="py-2 pr-3 font-medium">Details</th>
                <th className="py-2 font-medium">IP</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e, i) => (
                <tr key={`${e.ts}-${i}`} className="border-b border-slate-800/50 align-top">
                  <td className="py-2 pr-3 text-slate-400 whitespace-nowrap">{new Date(e.ts).toLocaleString()}</td>
                  <td className="py-2 pr-3 text-slate-200 font-mono whitespace-nowrap">{e.action}</td>
                  <td className="py-2 pr-3 text-slate-300">{e.actor}</td>
                  <td className="py-2 pr-3 text-slate-300">{e.target || '—'}</td>
                  <td className="py-2 pr-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${e.outcome === 'failure' ? 'bg-red-500/15 text-red-400' : 'bg-emerald-500/15 text-emerald-400'}`}>
                      {e.outcome}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-slate-500 break-words max-w-[320px]">{describeDetails(e.details) || '—'}</td>
                  <td className="py-2 text-slate-500 font-mono whitespace-nowrap">{e.ip || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-[11px] text-slate-600 mt-2">Showing {events.length} of {data?.events.length ?? 0} most recent events.</div>
        </div>
      )}
    </section>
  )
}
