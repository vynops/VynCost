// Manual recovery for an update that ended in `manual-recovery-required`.
//   node scripts/update-recover.js                          # show status (read-only)
//   node scripts/update-recover.js --restore --confirm-app-stopped
// Stop the application (e.g. `pm2 stop vyncost`) before restoring, then start it again.
const fs = require('node:fs')
const path = require('node:path')
const { stateDirectory, readStatus, readActiveJob, writeStatus, releaseLock } = require('../lib/update-job.js')
const { recoverUpdate } = require('../lib/update-files.js')

const root = fs.realpathSync(process.cwd())
const state = stateDirectory(root, false)
const status = readStatus(root)
const job = readActiveJob(root)
console.log(JSON.stringify({ status, activeJob: job ? { id: job.id, tag: job.tag, commit: job.commit, baseCommit: job.baseCommit } : null }, null, 2))

if (process.argv.includes('--restore')) {
  if (!process.argv.includes('--confirm-app-stopped')) {
    console.error('Stop the application first and pass --confirm-app-stopped.')
    process.exit(2)
  }
  if (!state || !job || !/^[a-f0-9-]{36}$/.test(job.id || '')) {
    console.error('No active update lock was found; nothing to recover.')
    process.exit(2)
  }
  const backupDir = path.join(state, `backup-${job.id}`)
  let restored = []
  if (fs.existsSync(path.join(backupDir, 'files', 'journal.json'))) {
    restored = recoverUpdate(root, path.join(backupDir, 'files'))
  }
  const previous = path.join(backupDir, 'previous-build')
  let buildRestored = false
  if (fs.existsSync(previous)) {
    const current = path.join(root, '.next')
    if (fs.existsSync(current)) fs.renameSync(current, path.join(backupDir, `failed-build-${Date.now()}`))
    fs.renameSync(previous, current)
    buildRestored = true
  }
  writeStatus(state, {
    id: job.id, tag: job.tag, commit: job.commit, baseCommit: job.baseCommit, approvedBy: job.approvedBy, phase: 'recovered',
    message: `Manually recovered ${restored.length} file(s)${buildRestored ? ' and the previous build' : ''}. Restart the application.`,
  })
  releaseLock(state)
  console.log(`Restored ${restored.length} file(s)${buildRestored ? ' and the previous build' : ''}; lock released. Start the application and verify it.`)
}
