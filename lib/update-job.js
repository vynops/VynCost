// Durable update status and the single-update lock, kept in a private directory under data/.
const { execFileSync } = require('node:child_process')
const { randomBytes, randomUUID } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { findNodeCli } = require('./update-pm2.js')
const { appendAuditEvent } = require('./audit-log.js')

const STATE_DIR = '.vyncost-updater'
const TERMINAL_PHASES = ['completed', 'rolled-back', 'failed', 'manual-recovery-required', 'recovered']

function stateDirectory(root, create) {
  let data
  try {
    data = fs.realpathSync(path.join(root, 'data'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    if (!create) return null
    fs.mkdirSync(path.join(root, 'data'), { mode: 0o700 })
    data = fs.realpathSync(path.join(root, 'data'))
  }
  const state = path.join(data, STATE_DIR)
  if (create) {
    try {
      fs.mkdirSync(state, { mode: 0o700 })
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  }
  let stat
  try {
    stat = fs.lstatSync(state)
  } catch (error) {
    if (!create && error.code === 'ENOENT') return null
    throw error
  }
  if (!stat.isDirectory() || stat.isSymbolicLink() ||
      (process.platform !== 'win32' && ((stat.mode & 0o077) !== 0 || stat.uid !== process.getuid()))) {
    throw new Error('Update state directory is not private')
  }
  return state
}

function writeStatus(state, status) {
  const record = { ...status, updatedAt: new Date().toISOString() }
  if (typeof record.message === 'string') record.message = record.message.slice(0, 2000)
  const temp = path.join(state, `status-${randomUUID()}.tmp`)
  const file = fs.openSync(temp, 'wx', 0o600)
  try {
    fs.writeFileSync(file, JSON.stringify(record))
    fs.fsyncSync(file)
  } finally {
    fs.closeSync(file)
  }
  try {
    fs.renameSync(temp, path.join(state, 'status.json'))
  } catch (error) {
    fs.unlinkSync(temp)
    throw error
  }
  return record
}

function readStatus(root) {
  const state = stateDirectory(root, false)
  if (!state) return null
  try {
    const file = path.join(state, 'status.json')
    const stat = fs.lstatSync(file)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 64 * 1024) throw new Error('Invalid update status file')
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

function isLocked(root) {
  const state = stateDirectory(root, false)
  return Boolean(state && fs.existsSync(path.join(state, 'active')))
}

function readActiveJob(root) {
  const state = stateDirectory(root, false)
  if (!state) return null
  const file = path.join(state, 'active', 'job.json')
  try {
    const stat = fs.lstatSync(file)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 8192) return null
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

function releaseLock(state) {
  const lock = path.join(state, 'active')
  try {
    fs.unlinkSync(path.join(lock, 'job.json'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  fs.rmdirSync(lock)
}

/** Records an update event in the shared audit log (never contains secrets). */
function appendAudit(root, entry) {
  const { action, user, tag, outcome, ...details } = entry
  appendAuditEvent({ action, actor: user, target: tag, outcome, details }, root)
}

/** Takes the update lock, records the job and launches the independent PM2 worker. */
function startJob(root, job, invoke) {
  const pm2 = findNodeCli('pm2')
  const state = stateDirectory(root, true)
  const lock = path.join(state, 'active')
  try {
    fs.mkdirSync(lock, { mode: 0o700 })
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('An update is already active or requires manual recovery')
    throw error
  }
  const id = randomUUID()
  const status = { id, tag: job.tag, commit: job.commit, baseCommit: job.baseCommit, approvedBy: job.approvedBy, phase: 'queued' }
  let record
  try {
    fs.writeFileSync(path.join(lock, 'job.json'), JSON.stringify({ ...job, id, healthToken: randomBytes(32).toString('hex') }), { flag: 'wx', mode: 0o600 })
    record = writeStatus(state, status)
  } catch (error) {
    try {
      releaseLock(state)
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'Unable to initialize update or release its lock')
    }
    throw error
  }
  const worker = path.join(root, 'scripts', 'update-worker.js')
  const run = invoke || ((cli, args) => execFileSync(process.execPath, [cli, ...args], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000,
  }))
  try {
    run(pm2, ['start', worker, '--name', `${job.appName}-update-${id}`, '--cwd', root, '--no-autorestart', '--', id])
  } catch (error) {
    throw new Error('Update worker launch could not be confirmed; manual review is required', { cause: error })
  }
  return record
}

module.exports = { STATE_DIR, TERMINAL_PHASES, stateDirectory, writeStatus, readStatus, readActiveJob, isLocked, releaseLock, appendAudit, startJob }
