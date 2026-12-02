// Plans and applies a release as a file transaction: only changed application files are
// touched, every affected file is backed up, and rollback refuses to overwrite files that
// changed after the update was applied.
const { randomUUID } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { isDeepStrictEqual } = require('node:util')
const { VERSION_FILE, maintenanceReasons } = require('./update-policy.js')
const { digest, validatePath, validateManifest, manifestFile } = require('./update-manifest.js')

const MAX_FILE_SIZE = 10 * 1024 * 1024
const MAX_UPDATE_SIZE = 100 * 1024 * 1024
const MAX_CHANGED_FILES = 300

function inspect(root, name) {
  const parts = validatePath(name)
  let current = root
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i])
    let stat
    try {
      stat = fs.lstatSync(current)
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
    if (stat.isSymbolicLink()) throw new Error(`Symbolic links are not allowed: ${name}`)
    if (i < parts.length - 1 && !stat.isDirectory()) throw new Error(`Invalid parent directory: ${name}`)
    if (i === parts.length - 1) {
      if (!stat.isFile() || stat.size > MAX_FILE_SIZE) throw new Error(`Invalid or oversized file: ${name}`)
      const content = fs.readFileSync(current)
      return { content, sha256: digest(content), mode: stat.mode & 0o777, uid: stat.uid, gid: stat.gid }
    }
  }
  return null
}

function matches(actual, expected) {
  if (!actual || !expected || actual.sha256 !== expected.sha256.toLowerCase()) return false
  return process.platform === 'win32' || Boolean(actual.mode & 0o111) === expected.executable
}

function sameMode(actual, expected) {
  return process.platform === 'win32' ? (actual & 0o200) === (expected & 0o200) : actual === expected
}

function sameOwner(actual, expected) {
  return process.platform === 'win32' || (actual.uid === expected.uid && actual.gid === expected.gid)
}

function targetMode(change) {
  let mode = change.before ? change.before.mode : (change.after.executable ? 0o755 : 0o644)
  if (process.platform !== 'win32') mode = change.after.executable ? mode | 0o100 : mode & ~0o111
  return mode
}

/** Reads and validates the installed release metadata from the application root. */
function readInstalledManifest(root) {
  const version = inspect(fs.realpathSync(root), VERSION_FILE)
  if (!version) return null
  let manifest
  try {
    manifest = JSON.parse(version.content.toString('utf8'))
  } catch {
    throw new Error('Installed release metadata is invalid')
  }
  return validateManifest(manifest)
}

/**
 * Builds the change plan. Throws (without changing anything) on policy violations,
 * conflicting client modifications or integrity failures.
 */
async function prepareUpdate(root, base, target, releaseBody, readFile) {
  validateManifest(base)
  validateManifest(target)
  if (!target.dataCompatible) throw new Error('Release has not been confirmed compatible with client data')
  const rootPath = fs.realpathSync(root)
  if (!fs.statSync(rootPath).isDirectory()) throw new Error('Invalid installation directory')
  const names = [...new Set([...Object.keys(base.files), ...Object.keys(target.files)])]
    .filter(name => {
      const before = manifestFile(base, name)
      const after = manifestFile(target, name)
      return !before || !after || before.sha256.toLowerCase() !== after.sha256.toLowerCase() || before.executable !== after.executable
    })
    .sort()
  if (names.length > MAX_CHANGED_FILES) throw new Error('Update contains too many changed files')
  const reasons = maintenanceReasons(releaseBody, names, { dataCompatible: target.dataCompatible })
  if (reasons.length) throw new Error(reasons.join(' '))
  const versionBefore = inspect(rootPath, VERSION_FILE)
  if (!versionBefore) throw new Error('Installed release metadata is unavailable')
  let recorded
  try {
    recorded = JSON.parse(versionBefore.content.toString('utf8'))
  } catch {
    throw new Error('Installed release metadata is invalid')
  }
  if (!isDeepStrictEqual(recorded, base)) throw new Error('Installed release metadata changed during preparation')

  let total = 0
  let originalTotal = 0
  const changes = []
  const conflicts = []
  for (const name of names) {
    const before = manifestFile(base, name)
    const after = manifestFile(target, name)
    const actual = inspect(rootPath, name)
    if ((!after && !actual) || matches(actual, after)) continue
    if ((before && !matches(actual, before)) || (!before && actual)) {
      conflicts.push(name)
      continue
    }
    if (actual && (originalTotal += actual.content.length) > MAX_UPDATE_SIZE) {
      throw new Error('Existing files are too large for automatic installation')
    }
    let content = null
    if (after) {
      if (after.size > MAX_FILE_SIZE || (total += after.size) > MAX_UPDATE_SIZE) {
        throw new Error('Update is too large for automatic installation')
      }
      content = await readFile(name, after)
      if (!Buffer.isBuffer(content) || content.length !== after.size || digest(content) !== after.sha256.toLowerCase()) {
        throw new Error(`Release file failed integrity verification: ${name}`)
      }
    }
    changes.push({ name, before: actual, after, content })
  }
  if (conflicts.length) {
    const error = new Error(`Locally modified files conflict with the release: ${conflicts.join(', ')}`)
    error.conflicts = conflicts
    throw error
  }
  const content = Buffer.from(JSON.stringify(target) + '\n')
  changes.push({
    name: VERSION_FILE,
    before: versionBefore,
    after: { sha256: digest(content), size: content.length, executable: false },
    content,
  })
  return { root: rootPath, changes }
}

function ensureParents(root, name, created) {
  const parts = validatePath(name)
  let current = root
  for (const part of parts.slice(0, -1)) {
    current = path.join(current, part)
    try {
      const stat = fs.lstatSync(current)
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error(`Invalid parent directory: ${name}`)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      fs.mkdirSync(current)
      created.push(current)
    }
  }
  return path.join(current, parts[parts.length - 1])
}

function writeAtomic(destination, content, mode, owner) {
  const temporary = `${destination}.vyncost-${randomUUID()}.tmp`
  let created = false
  let moved = false
  try {
    const fd = fs.openSync(temporary, 'wx', mode)
    created = true
    try {
      fs.writeFileSync(fd, content)
      if (owner && process.platform !== 'win32') fs.fchownSync(fd, owner.uid, owner.gid)
      fs.fchmodSync(fd, mode)
      fs.fsyncSync(fd)
    } finally {
      fs.closeSync(fd)
    }
    fs.renameSync(temporary, destination)
    moved = true
  } finally {
    if (created && !moved) {
      try {
        fs.unlinkSync(temporary)
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }
  }
}

function isUpdated(actual, change) {
  return change.after
    ? Boolean(actual) && actual.sha256 === change.after.sha256.toLowerCase() && sameMode(actual.mode, targetMode(change)) &&
      (!change.before || sameOwner(actual, change.before))
    : !actual
}

function rollbackUpdate(transaction) {
  const failures = []
  const backups = new Map()
  for (const change of transaction.applied) {
    try {
      if (!isUpdated(inspect(transaction.root, change.name), change)) {
        throw new Error(`File changed after update; refusing to overwrite: ${change.name}`)
      }
      if (change.before) {
        const content = fs.readFileSync(path.join(transaction.backupDir, 'files', ...validatePath(change.name)))
        if (digest(content) !== change.before.sha256) throw new Error(`Backup integrity check failed: ${change.name}`)
        backups.set(change.name, content)
      }
    } catch (error) {
      failures.push(error)
    }
  }
  if (failures.length) throw new AggregateError(failures, 'File rollback was incomplete')

  // Restore application files first and release metadata last.
  const reversed = [...transaction.applied].reverse()
  const ordered = [...reversed.filter(change => change.name !== VERSION_FILE), ...reversed.filter(change => change.name === VERSION_FILE)]
  for (const change of ordered) {
    if (change.name === VERSION_FILE && failures.length) continue
    try {
      if (!isUpdated(inspect(transaction.root, change.name), change)) {
        throw new Error(`File changed after update; refusing to overwrite: ${change.name}`)
      }
      const destination = path.join(transaction.root, ...validatePath(change.name))
      if (change.before) writeAtomic(destination, backups.get(change.name), change.before.mode, change.before)
      else fs.unlinkSync(destination)
    } catch (error) {
      failures.push(error)
    }
  }
  for (const directory of [...transaction.created].reverse()) {
    try {
      fs.rmdirSync(directory)
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTEMPTY') failures.push(error)
    }
  }
  if (failures.length) throw new AggregateError(failures, 'File rollback was incomplete')
}

function unchanged(actual, before) {
  return before
    ? Boolean(actual) && actual.sha256 === before.sha256 && actual.mode === before.mode && sameOwner(actual, before)
    : !actual
}

function applyUpdate(prepared, backupDir) {
  fs.mkdirSync(backupDir, { mode: 0o700 })
  const transaction = { root: prepared.root, backupDir: fs.realpathSync(backupDir), applied: [], created: [] }
  for (const change of prepared.changes) {
    const actual = inspect(prepared.root, change.name)
    if (!unchanged(actual, change.before)) throw new Error(`Client file changed during update preparation: ${change.name}`)
    if (actual) {
      const backup = path.join(transaction.backupDir, 'files', ...validatePath(change.name))
      fs.mkdirSync(path.dirname(backup), { recursive: true, mode: 0o700 })
      fs.writeFileSync(backup, actual.content, { flag: 'wx', mode: 0o600 })
    }
  }

  const journal = {
    version: 1,
    root: transaction.root,
    changes: prepared.changes.map(change => ({
      name: change.name,
      before: change.before ? { sha256: change.before.sha256, mode: change.before.mode, uid: change.before.uid, gid: change.before.gid } : null,
      after: change.after ? { sha256: change.after.sha256, executable: change.after.executable } : null,
    })),
  }
  const journalFile = fs.openSync(path.join(transaction.backupDir, 'journal.json'), 'wx', 0o600)
  try {
    fs.writeFileSync(journalFile, JSON.stringify(journal))
    fs.fsyncSync(journalFile)
  } finally {
    fs.closeSync(journalFile)
  }

  try {
    for (const change of prepared.changes) {
      if (!unchanged(inspect(prepared.root, change.name), change.before)) {
        throw new Error(`Client file changed during update: ${change.name}`)
      }
      const destination = ensureParents(prepared.root, change.name, transaction.created)
      if (change.after) writeAtomic(destination, change.content, targetMode(change), change.before)
      else fs.unlinkSync(destination)
      transaction.applied.push(change)
    }
    return transaction
  } catch (error) {
    try {
      rollbackUpdate(transaction)
    } catch (rollbackError) {
      const failure = new AggregateError([error, rollbackError], 'Update failed and file rollback was incomplete')
      failure.manualRecoveryRequired = true
      throw failure
    }
    throw error
  }
}

/** Restores files recorded in a backup journal; used by the manual recovery script. */
function recoverUpdate(root, backupDir) {
  const rootPath = fs.realpathSync(root)
  const backupPath = fs.realpathSync(backupDir)
  const journal = JSON.parse(fs.readFileSync(path.join(backupPath, 'journal.json'), 'utf8'))
  if (!journal || journal.version !== 1 || journal.root !== rootPath ||
      !Array.isArray(journal.changes) || journal.changes.length > MAX_CHANGED_FILES + 1) {
    throw new Error('Invalid update recovery journal')
  }
  const names = new Set()
  for (const change of journal.changes) {
    if (!change || typeof change !== 'object') throw new Error('Invalid update recovery journal')
    validatePath(change.name)
    const key = change.name.toLowerCase()
    if ((key === VERSION_FILE && change.name !== VERSION_FILE) || names.has(key)) throw new Error('Invalid update recovery journal')
    names.add(key)
    if ((!change.before && change.before !== null) || (!change.after && change.after !== null) || (!change.before && !change.after)) {
      throw new Error('Invalid update recovery journal')
    }
    if (change.before && (!/^[a-f0-9]{64}$/.test(change.before.sha256 || '') ||
        !Number.isInteger(change.before.mode) || change.before.mode < 0 || change.before.mode > 0o777 ||
        !Number.isInteger(change.before.uid) || change.before.uid < 0 || !Number.isInteger(change.before.gid) || change.before.gid < 0)) {
      throw new Error('Invalid update recovery journal')
    }
    if (change.after && (!/^[a-f0-9]{64}$/i.test(change.after.sha256 || '') || typeof change.after.executable !== 'boolean')) {
      throw new Error('Invalid update recovery journal')
    }
  }
  const paths = journal.changes.filter(change => change.name !== VERSION_FILE).map(change => change.name)
  if (maintenanceReasons('VYNCOST_DATA_COMPATIBLE: true', paths).length) {
    throw new Error('Update recovery includes protected or unsupported paths')
  }
  const applied = []
  for (const change of journal.changes) {
    const actual = inspect(rootPath, change.name)
    const original = change.before
      ? Boolean(actual) && actual.sha256 === change.before.sha256 && sameMode(actual.mode, change.before.mode) && sameOwner(actual, change.before)
      : !actual
    if (original) continue
    if (!isUpdated(actual, change)) throw new Error(`Client file conflicts with recovery: ${change.name}`)
    applied.push(change)
  }
  rollbackUpdate({ root: rootPath, backupDir: backupPath, applied, created: [] })
  return applied.map(change => change.name)
}

module.exports = { readInstalledManifest, prepareUpdate, applyUpdate, rollbackUpdate, recoverUpdate }
