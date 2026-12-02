// Independent update worker, launched as a separate PM2 process by the install API.
// Usage (internal): pm2 start scripts/update-worker.js --no-autorestart -- <job-id>
const fs = require('node:fs')
const path = require('node:path')
const { stateDirectory, writeStatus, readStatus, releaseLock, appendAudit, TERMINAL_PHASES } = require('../lib/update-job.js')
const { loadApprovedRelease } = require('../lib/update-source.js')
const { readInstalledManifest } = require('../lib/update-files.js')
const { createRuntime } = require('../lib/update-pm2.js')
const { runUpdate, describe } = require('../lib/update-runner.js')

function validJob(job, id) {
  return job && job.id === id && /^[a-f0-9-]{36}$/.test(job.id) &&
    /^[a-f0-9]{40}$/i.test(job.baseCommit || '') && /^[a-f0-9]{40}$/i.test(job.commit || '') &&
    /^[a-z0-9._-]{1,128}$/i.test(job.tag || '') && /^[a-f0-9]{64}$/.test(job.healthToken || '') &&
    /^[A-Za-z0-9._-]{1,64}$/.test(job.appName || '') && Number.isSafeInteger(job.appId) &&
    Number.isSafeInteger(job.approvedPid) && Number.isSafeInteger(job.port)
}

async function main() {
  const root = fs.realpathSync(process.cwd())
  const state = stateDirectory(root, false)
  if (!state) throw new Error('Update state directory is unavailable')
  const job = JSON.parse(fs.readFileSync(path.join(state, 'active', 'job.json'), 'utf8'))
  const identity = { id: job.id, tag: job.tag, commit: job.commit, baseCommit: job.baseCommit, approvedBy: job.approvedBy }
  if (!validJob(job, process.argv[2])) throw new Error('Invalid update job')
  const previous = readStatus(root)
  if (!previous || previous.id !== job.id || previous.phase !== 'queued') {
    writeStatus(state, { ...identity, phase: 'manual-recovery-required', message: 'An interrupted update was detected; manual review is required.' })
    appendAudit(root, { action: 'update-result', user: job.approvedBy, tag: job.tag, outcome: 'failure', phase: 'manual-recovery-required' })
    throw new Error('An interrupted update requires manual recovery')
  }
  let phase = 'queued'
  const report = async (next, message) => {
    writeStatus(state, { ...identity, phase: next, ...(message ? { message } : {}) })
    phase = next
    console.log(`[update-worker] ${next}${message ? `: ${message}` : ''}`)
  }
  try {
    await report('checking')
    const base = readInstalledManifest(root)
    if (!base || base.commit !== job.baseCommit) throw new Error('Installed release changed after approval')
    const release = await loadApprovedRelease(base, job.tag, job.commit)
    const runtime = createRuntime({
      root, appName: job.appName, appId: job.appId, approvedPid: job.approvedPid, port: job.port, healthToken: job.healthToken,
    })
    await runUpdate({
      root, backupDir: path.join(state, `backup-${job.id}`), base, target: release.manifest,
      releaseBody: release.release.body, readFile: release.readFile, runtime, onStatus: report,
    })
  } catch (error) {
    console.error('[update-worker]', error)
    if (phase === 'checking' || phase === 'queued') await report('failed', `No files were changed: ${describe(error)}`)
    else if (!error.statusRecorded && !TERMINAL_PHASES.includes(phase)) await report('manual-recovery-required', describe(error))
  }
  appendAudit(root, {
    action: 'update-result', user: job.approvedBy, tag: job.tag, outcome: phase === 'completed' ? 'success' : 'failure',
    phase, commit: job.commit, baseCommit: job.baseCommit,
  })
  if (phase === 'completed' || phase === 'rolled-back' || phase === 'failed') {
    try {
      releaseLock(state)
    } catch (error) {
      await report('manual-recovery-required', `The update lock could not be released: ${error.message}`)
      throw error
    }
  }
}

main().catch(error => {
  console.error('[update-worker] Status or cleanup failed; manual review is required.', error)
  process.exitCode = 1
})
