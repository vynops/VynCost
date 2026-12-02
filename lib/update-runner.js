// Orchestrates one update: revalidate, stop, back up, replace files, build, restart and
// health-check. Failures roll back when it is safe; otherwise manual recovery is required.
const fs = require('node:fs')
const path = require('node:path')
const { prepareUpdate, applyUpdate, rollbackUpdate } = require('./update-files.js')

function describe(error) {
  if (!error) return 'Unknown error'
  const parts = [error.message]
  if (error instanceof AggregateError) parts.push(...error.errors.map(describe))
  if (error.cause) parts.push(describe(error.cause))
  return [...new Set(parts.filter(Boolean))].join(' | ')
}

async function runUpdate(options) {
  const { root, backupDir, base, target, releaseBody, readFile, runtime, onStatus } = options
  await onStatus('checking')
  const plan = await prepareUpdate(root, base, target, releaseBody, readFile)
  await runtime.check(base.commit)
  fs.mkdirSync(backupDir, { mode: 0o700 })
  await onStatus('stopping')
  try {
    await runtime.stop()
  } catch (error) {
    try {
      await onStatus('manual-recovery-required', `Application stop could not be confirmed: ${describe(error)}`)
    } catch (statusError) {
      throw new AggregateError([error, statusError], 'Application stop failed and status could not be recorded')
    }
    const failure = new Error('Application stop could not be confirmed; manual review is required', { cause: error })
    failure.statusRecorded = true
    throw failure
  }

  let buildBackedUp = false
  let transaction = null
  let possiblyRunning = false
  try {
    await onStatus('backing-up')
    await runtime.backupBuild(backupDir)
    buildBackedUp = true
    await onStatus('replacing-files', `${plan.changes.length} file(s)`)
    transaction = applyUpdate(plan, path.join(backupDir, 'files'))
    await onStatus('building')
    await runtime.build()
    await onStatus('starting')
    possiblyRunning = true
    await runtime.start()
    if (!await runtime.healthy(target.commit)) throw new Error('Updated application failed its health check')
    await onStatus('completed', `Installed ${target.tag} (${target.commit.slice(0, 12)})`)
  } catch (error) {
    if (error && error.manualRecoveryRequired === true) {
      try {
        await onStatus('manual-recovery-required', describe(error))
      } catch (statusError) {
        throw new AggregateError([error, statusError], 'Manual recovery is required and status could not be recorded')
      }
      error.statusRecorded = true
      throw error
    }
    const statusFailures = []
    try {
      await onStatus('rolling-back', describe(error))
    } catch (statusError) {
      statusFailures.push(statusError)
    }
    try {
      if (possiblyRunning) {
        await runtime.stop()
        possiblyRunning = false
      }
      if (transaction) rollbackUpdate(transaction)
      if (buildBackedUp) await runtime.restoreBuild(backupDir)
      possiblyRunning = true
      await runtime.start()
      if (!await runtime.healthy(base.commit)) throw new Error('Restored application failed its health check')
    } catch (rollbackError) {
      try {
        await onStatus('manual-recovery-required', `Update failed: ${describe(error)}. Automatic recovery was incomplete: ${describe(rollbackError)}`)
      } catch (statusError) {
        throw new AggregateError([error, rollbackError, statusError], 'Update failed and recovery status could not be recorded')
      }
      const failure = new AggregateError([error, ...statusFailures, rollbackError], 'Update failed and automatic recovery was incomplete')
      failure.statusRecorded = true
      throw failure
    }
    try {
      await onStatus('rolled-back', `Update failed and the previous version was restored: ${describe(error)}`)
    } catch (statusError) {
      statusFailures.push(statusError)
    }
    if (statusFailures.length) {
      throw new AggregateError([error, ...statusFailures], 'The previous application was restored, but recovery status could not be recorded')
    }
    const failure = new Error('Update failed; the previous application was restored', { cause: error })
    failure.statusRecorded = true
    throw failure
  }
}

module.exports = { runUpdate, describe }
