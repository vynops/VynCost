// Append-only audit trail in data/audit.jsonl (client data; never shipped or replaced by updates).
// Entries must never contain secrets or setting values — only actions, actors, targets and changed keys.
const fs = require('node:fs')
const path = require('node:path')

const FILE = 'audit.jsonl'
const MAX_BYTES = 5 * 1024 * 1024

function auditFile(root) {
  const dir = path.join(root || process.cwd(), 'data')
  fs.mkdirSync(dir, { recursive: true })
  return path.join(dir, FILE)
}

function clean(value, max = 256) {
  return typeof value === 'string' ? value.replace(/[\r\n\t]/g, ' ').slice(0, max) : value
}

/**
 * Records an event. Failures are logged but never thrown, so auditing cannot break the audited action.
 * @param {{action: string, actor?: string, target?: string, outcome?: 'success'|'failure', ip?: string, details?: object}} entry
 * @param {string} [root]
 * @returns {boolean}
 */
function appendAuditEvent(entry, root) {
  try {
    const file = auditFile(root)
    try {
      if (fs.statSync(file).size > MAX_BYTES) fs.renameSync(file, file.replace(/\.jsonl$/, '.1.jsonl'))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    const record = {
      ts: new Date().toISOString(),
      action: clean(entry.action, 64),
      actor: clean(entry.actor || 'system'),
      ...(entry.target ? { target: clean(entry.target) } : {}),
      outcome: entry.outcome || 'success',
      ...(entry.ip ? { ip: clean(entry.ip, 64) } : {}),
      ...(entry.details ? { details: entry.details } : {}),
    }
    fs.appendFileSync(file, JSON.stringify(record) + '\n', { mode: 0o600 })
    return true
  } catch (error) {
    console.error('[audit] Unable to record event', entry && entry.action, error.message)
    return false
  }
}

/**
 * Returns the newest events first (current file plus one rotated file).
 * @param {number} [limit]
 * @param {string} [root]
 */
function readAuditEvents(limit = 500, root) {
  const file = auditFile(root)
  const lines = []
  for (const f of [file.replace(/\.jsonl$/, '.1.jsonl'), file]) {
    try {
      lines.push(...fs.readFileSync(f, 'utf8').split('\n'))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  const events = []
  for (let i = lines.length - 1; i >= 0 && events.length < limit; i--) {
    if (!lines[i]) continue
    try {
      events.push(JSON.parse(lines[i]))
    } catch {
      // skip a torn or corrupted line
    }
  }
  return events
}

/**
 * Best-effort client address from the reverse proxy headers.
 * @param {{get(name: string): string | null}} headers
 */
function clientIp(headers) {
  const forwarded = headers.get('x-forwarded-for')
  return (forwarded ? forwarded.split(',')[0] : headers.get('x-real-ip') || '').trim() || undefined
}

module.exports = { appendAuditEvent, readAuditEvents, clientIp }
