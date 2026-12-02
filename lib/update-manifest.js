// Release manifest validation, manifest diffing and a minimal in-memory tar reader.
const { createHash } = require('node:crypto')
const zlib = require('node:zlib')
const { VERSION_FILE } = require('./update-policy.js')

const PRODUCT = 'vyncost'
const MAX_MANIFEST_FILES = 10000
const TAG_PATTERN = /^[a-z0-9._-]{1,128}$/i
const COMMIT_PATTERN = /^[a-f0-9]{40}$/i
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/

function digest(content) {
  return createHash('sha256').update(content).digest('hex')
}

function validatePath(name) {
  if (typeof name !== 'string' || name.length === 0 || name.length > 1024 ||
      name.startsWith('/') || name.includes('\\') || name.includes(':') || name.includes('\0')) {
    throw new Error('Release contains an invalid path')
  }
  const parts = name.split('/')
  if (parts.some(part => !part || part === '.' || part === '..' || /[. ]$/.test(part) ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
    throw new Error('Release contains an invalid path')
  }
  return parts
}

function validateManifest(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) ||
      manifest.schema !== 1 || manifest.product !== PRODUCT ||
      typeof manifest.tag !== 'string' || !TAG_PATTERN.test(manifest.tag) ||
      typeof manifest.commit !== 'string' || !COMMIT_PATTERN.test(manifest.commit) ||
      typeof manifest.date !== 'string' || !DATE_PATTERN.test(manifest.date) || Number.isNaN(Date.parse(manifest.date)) ||
      typeof manifest.dataCompatible !== 'boolean' ||
      !manifest.files || typeof manifest.files !== 'object' || Array.isArray(manifest.files)) {
    throw new Error('Invalid release manifest')
  }
  const names = Object.keys(manifest.files)
  if (names.length > MAX_MANIFEST_FILES) throw new Error('Release contains too many files')
  const folded = new Set()
  for (const name of names) {
    validatePath(name)
    const key = name.toLowerCase()
    if (key === VERSION_FILE) throw new Error('Release contains a reserved metadata path')
    if (folded.has(key)) throw new Error('Release contains conflicting paths')
    folded.add(key)
    const file = manifest.files[name]
    if (!file || typeof file !== 'object' || typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(file.sha256) ||
        !Number.isSafeInteger(file.size) || file.size < 0 || typeof file.executable !== 'boolean') {
      throw new Error('Invalid file metadata in release manifest')
    }
  }
  return manifest
}

function manifestFile(manifest, name) {
  return Object.prototype.hasOwnProperty.call(manifest.files, name) ? manifest.files[name] : null
}

/** Lists files added, changed (content or executable bit) and deleted between two manifests. */
function diffManifests(base, target) {
  const added = []
  const changed = []
  const deleted = []
  for (const name of Object.keys(target.files)) {
    const before = manifestFile(base, name)
    const after = target.files[name]
    if (!before) added.push(name)
    else if (before.sha256.toLowerCase() !== after.sha256.toLowerCase() || before.executable !== after.executable) changed.push(name)
  }
  for (const name of Object.keys(base.files)) if (!manifestFile(target, name)) deleted.push(name)
  return { added: added.sort(), changed: changed.sort(), deleted: deleted.sort() }
}

function parseChecksums(text) {
  const sums = new Map()
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue
    const match = /^([a-f0-9]{64}) [ *]([A-Za-z0-9._-]{1,128})$/i.exec(line)
    if (!match || sums.has(match[2])) throw new Error('Release checksum file is invalid')
    sums.set(match[2], match[1].toLowerCase())
  }
  return sums
}

function cString(buffer) {
  const end = buffer.indexOf(0)
  return buffer.subarray(0, end === -1 ? buffer.length : end).toString('utf8')
}

function parsePax(body) {
  const values = {}
  let offset = 0
  while (offset < body.length) {
    const space = body.indexOf(0x20, offset)
    if (space === -1) break
    const length = Number(body.subarray(offset, space).toString('ascii'))
    if (!Number.isSafeInteger(length) || length <= 0 || offset + length > body.length) throw new Error('Release package is invalid')
    const record = body.subarray(space + 1, offset + length - 1).toString('utf8')
    const equals = record.indexOf('=')
    if (equals > 0) values[record.slice(0, equals)] = record.slice(equals + 1)
    offset += length
  }
  return values
}

/**
 * Reads regular files from a .tar.gz package entirely in memory. Links and special
 * entries are ignored so nothing from the archive can escape onto the filesystem.
 */
function readTarGz(archive, maxBytes) {
  const data = zlib.gunzipSync(archive, { maxOutputLength: maxBytes })
  const files = new Map()
  let offset = 0
  let longName = null
  let paxPath = null
  while (offset + 512 <= data.length) {
    const header = data.subarray(offset, offset + 512)
    if (header.every(byte => byte === 0)) break
    if (!header.subarray(257, 262).equals(Buffer.from('ustar'))) throw new Error('Release package is invalid')
    let sum = 0
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 0x20 : header[i]
    if (parseInt(cString(header.subarray(148, 156)).trim(), 8) !== sum) throw new Error('Release package is corrupt')
    const size = parseInt(cString(header.subarray(124, 136)).trim() || '0', 8)
    if (!Number.isSafeInteger(size) || size < 0) throw new Error('Release package is invalid')
    const type = header[156] === 0 ? '0' : String.fromCharCode(header[156])
    const start = offset + 512
    if (start + size > data.length) throw new Error('Release package is truncated')
    const body = data.subarray(start, start + size)
    offset = start + Math.ceil(size / 512) * 512
    if (type === 'L') { longName = cString(body); continue }
    if (type === 'x') { paxPath = parsePax(body).path ?? null; continue }
    if (type === 'g') continue
    const prefix = cString(header.subarray(345, 500))
    const shortName = cString(header.subarray(0, 100))
    let name = paxPath ?? longName ?? (prefix ? `${prefix}/${shortName}` : shortName)
    paxPath = null
    longName = null
    name = name.replace(/^(?:\.\/)+/, '')
    if (type !== '0' && type !== '7') continue
    if (files.has(name)) throw new Error('Release package contains duplicate paths')
    files.set(name, Buffer.from(body))
  }
  return files
}

module.exports = {
  PRODUCT, TAG_PATTERN, COMMIT_PATTERN, digest, validatePath, validateManifest, manifestFile, diffManifests,
  parseChecksums, readTarGz,
}
