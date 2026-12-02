// GitHub release access. All downloads are restricted to GitHub hosts, size-limited
// and verified against the published SHA-256 checksum file and per-file manifest.
const { isDeepStrictEqual } = require('node:util')
const { VERSION_FILE, hasDataMarker, maintenanceReasons } = require('./update-policy.js')
const {
  TAG_PATTERN, COMMIT_PATTERN, digest, validateManifest, diffManifests, parseChecksums, readTarGz,
} = require('./update-manifest.js')

const ASSETS = { package: 'vyncost-source.tar.gz', manifest: 'vyncost-manifest.json', checksums: 'vyncost-sha256.txt' }
const MAX_JSON = 5 * 1024 * 1024
const MAX_PACKAGE = 100 * 1024 * 1024
const MAX_UNPACKED = 400 * 1024 * 1024
const MAX_COMPARE_FILES = 300
const API_HOSTS = new Set(['api.github.com'])
const RELEASE_HOSTS = new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'])

function repository() {
  const repo = process.env.VYNCOST_UPDATE_REPO || 'vynops/VynCost'
  if (!/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(repo)) throw new Error('VYNCOST_UPDATE_REPO is invalid')
  return repo
}
const api = () => `https://api.github.com/repos/${repository()}`
const assetUrl = (tag, name) => `https://github.com/${repository()}/releases/download/${encodeURIComponent(tag)}/${name}`

async function getBytes(url, maxSize, allowedHosts, accept = 'application/octet-stream') {
  let current = new URL(url)
  for (let redirects = 0; redirects <= 5; redirects++) {
    if (current.protocol !== 'https:' || current.port || !allowedHosts.has(current.hostname)) {
      throw new Error('Release download redirected to an untrusted host')
    }
    const response = await globalThis.fetch(current, {
      headers: { Accept: accept, 'User-Agent': 'vyncost-updater' },
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    })
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location')
      if (!location) throw new Error('Release download redirect is missing a destination')
      current = new URL(location, current)
      continue
    }
    if (!response.ok) {
      const error = new Error(`GitHub request failed (HTTP ${response.status})`)
      error.status = response.status
      throw error
    }
    const length = response.headers.get('content-length')
    if (length && (!/^\d+$/.test(length) || Number(length) > maxSize)) throw new Error('Release download is too large')
    const reader = response.body?.getReader()
    if (!reader) return Buffer.alloc(0)
    const chunks = []
    let total = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > maxSize) {
          await reader.cancel()
          throw new Error('Release download is too large')
        }
        chunks.push(Buffer.from(value))
      }
    } finally {
      reader.releaseLock()
    }
    return Buffer.concat(chunks, total)
  }
  throw new Error('Release download redirected too many times')
}

async function getJson(url) {
  const bytes = await getBytes(url, MAX_JSON, API_HOSTS, 'application/vnd.github+json')
  try {
    return JSON.parse(bytes.toString('utf8'))
  } catch {
    throw new Error('GitHub returned invalid release information')
  }
}

/** Returns the latest published (non-draft, non-prerelease) release, or null when none exists. */
async function fetchLatestRelease() {
  let release
  try {
    release = await getJson(`${api()}/releases/latest`)
  } catch (error) {
    if (error.status === 404) return null
    throw error
  }
  if (!release || typeof release.tag_name !== 'string' || !TAG_PATTERN.test(release.tag_name) ||
      release.draft !== false || release.prerelease !== false || !Array.isArray(release.assets) ||
      (release.body !== null && release.body !== undefined && typeof release.body !== 'string')) {
    throw new Error('GitHub returned invalid release information')
  }
  return {
    tag: release.tag_name,
    name: typeof release.name === 'string' ? release.name : null,
    publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
    url: typeof release.html_url === 'string' ? release.html_url : null,
    body: release.body || '',
    assets: release.assets.filter(asset => asset && typeof asset.name === 'string').map(asset => asset.name),
  }
}

function missingAssets(release) {
  return Object.values(ASSETS).filter(name => !release.assets.includes(name))
}

/** Downloads and verifies the release manifest (and optionally the package) for a tag. */
async function loadReleaseAssets(tag, options = {}) {
  if (typeof tag !== 'string' || !TAG_PATTERN.test(tag)) throw new Error('Invalid release tag')
  const sums = parseChecksums((await getBytes(assetUrl(tag, ASSETS.checksums), 64 * 1024, RELEASE_HOSTS)).toString('utf8'))
  if (!sums.has(ASSETS.manifest) || !sums.has(ASSETS.package)) throw new Error('Release checksums are incomplete')
  const manifestBytes = await getBytes(assetUrl(tag, ASSETS.manifest), MAX_JSON, RELEASE_HOSTS)
  if (digest(manifestBytes) !== sums.get(ASSETS.manifest)) throw new Error('Release manifest checksum does not match')
  let manifest
  try {
    manifest = JSON.parse(manifestBytes.toString('utf8'))
  } catch {
    throw new Error('Release manifest is invalid')
  }
  validateManifest(manifest)
  if (manifest.tag !== tag) throw new Error('Release manifest does not belong to this release')
  let files = null
  if (options.withPackage) {
    const archive = await getBytes(assetUrl(tag, ASSETS.package), MAX_PACKAGE, RELEASE_HOSTS)
    if (digest(archive) !== sums.get(ASSETS.package)) throw new Error('Release package checksum does not match')
    files = readTarGz(archive, MAX_UNPACKED)
    const embedded = files.get(VERSION_FILE)
    if (!embedded || !embedded.equals(manifestBytes)) throw new Error('Release package metadata does not match its manifest')
  }
  return { manifest, files }
}

async function compareCommits(base, head) {
  const comparison = await getJson(`${api()}/compare/${base}...${encodeURIComponent(head)}?per_page=${MAX_COMPARE_FILES}`)
  if (!comparison || !['ahead', 'behind', 'identical', 'diverged'].includes(comparison.status) ||
      (comparison.files !== undefined && !Array.isArray(comparison.files))) {
    throw new Error('GitHub returned an invalid comparison')
  }
  const files = (comparison.files || []).filter(file => file && typeof file.filename === 'string')
  return {
    status: comparison.status,
    headCommit: comparison.head_commit && COMMIT_PATTERN.test(comparison.head_commit.sha || '') ? comparison.head_commit.sha : null,
    files,
    complete: files.length < MAX_COMPARE_FILES && (comparison.files || []).length === files.length,
  }
}

/** The installed release metadata must exactly match the manifest published for its tag. */
async function verifyBaseline(local) {
  validateManifest(local)
  let published
  try {
    published = (await loadReleaseAssets(local.tag)).manifest
  } catch (error) {
    throw new Error(`Published manifest for installed release ${local.tag} is unavailable: ${error.message}`)
  }
  if (!isDeepStrictEqual(published, local)) {
    throw new Error('Installed release metadata does not match the published release manifest')
  }
}

function changedPaths(diff) {
  return [...diff.added, ...diff.changed, ...diff.deleted]
}

/** Full revalidation used by the verification step and again by the update worker. */
async function loadApprovedRelease(base, tag, commit) {
  if (typeof tag !== 'string' || !TAG_PATTERN.test(tag) || typeof commit !== 'string' || !COMMIT_PATTERN.test(commit)) {
    throw new Error('Invalid approved release identity')
  }
  validateManifest(base)
  const latest = await fetchLatestRelease()
  if (!latest || latest.tag !== tag) throw new Error('The approved release is no longer the latest published release')
  if (!hasDataMarker(latest.body)) throw new Error('The publisher has not confirmed compatibility with existing client data')
  if (missingAssets(latest).length) throw new Error('The release is missing its package, manifest or checksums')
  await verifyBaseline(base)
  const { manifest, files } = await loadReleaseAssets(tag, { withPackage: true })
  if (manifest.commit !== commit) throw new Error('The release manifest does not match the approved commit')
  if (manifest.commit === base.commit) throw new Error('The approved release is already installed')
  const comparison = await compareCommits(base.commit, commit)
  if (comparison.status !== 'ahead' || comparison.headCommit !== commit) {
    throw new Error('The approved release is not a newer version of the installed release')
  }
  const reasons = maintenanceReasons(latest.body, changedPaths(diffManifests(base, manifest)), { dataCompatible: manifest.dataCompatible })
  if (reasons.length) throw new Error(reasons.join(' '))
  return {
    release: latest,
    manifest,
    readFile: async name => {
      const content = files.get(name)
      if (!content) throw new Error(`Release package is missing ${name}`)
      return Buffer.from(content)
    },
  }
}

/** Read-only update check for display. Never throws; failures are reported explicitly. */
async function checkRelease(installed, local) {
  const result = {
    status: 'unknown', message: '', release: null, targetCommit: null, targetDate: null,
    files: null, filesComplete: true, maintenance: [], baseline: { status: 'not-applicable', message: '' },
  }
  if (installed.source === 'manifest' && local) {
    try {
      await verifyBaseline(local)
      result.baseline = { status: 'trusted', message: 'Installed metadata matches the published release manifest.' }
    } catch (error) {
      result.baseline = { status: 'untrusted', message: error.message }
    }
  } else {
    result.baseline.message = 'Installation from the app requires a verified release-package installation.'
  }

  let latest
  try {
    latest = await fetchLatestRelease()
  } catch (error) {
    return { ...result, status: 'error', message: `Unable to check GitHub for releases: ${error.message}` }
  }
  if (!latest) return { ...result, status: 'unavailable', message: 'No published release was found, or the repository is inaccessible.' }
  result.release = { tag: latest.tag, name: latest.name, publishedAt: latest.publishedAt, url: latest.url }

  let target = null
  const missing = missingAssets(latest)
  if (missing.length) {
    result.maintenance.push(`The release is missing required assets: ${missing.join(', ')}.`)
  } else {
    try {
      target = (await loadReleaseAssets(latest.tag)).manifest
      result.targetCommit = target.commit
      result.targetDate = target.date
    } catch (error) {
      result.maintenance.push(`The release manifest could not be verified: ${error.message}`)
    }
  }

  if (!installed.commit) {
    return { ...result, status: 'unknown', message: 'The installed version is unavailable; comparison is not possible.' }
  }
  if (target && target.commit === installed.commit) {
    return { ...result, status: 'current', message: 'The installed version matches the latest release.', files: { added: [], changed: [], deleted: [] } }
  }

  let comparison
  try {
    comparison = await compareCommits(installed.commit, target ? target.commit : latest.tag)
  } catch (error) {
    return { ...result, status: 'error', message: `Unable to compare the installed version with ${latest.tag}: ${error.message}` }
  }
  if (!result.targetCommit && comparison.headCommit) result.targetCommit = comparison.headCommit
  if (comparison.status === 'identical') {
    return { ...result, status: 'current', message: 'The installed version matches the latest release.', files: { added: [], changed: [], deleted: [] } }
  }
  if (comparison.status !== 'ahead') {
    return { ...result, status: 'unknown', message: 'The installed version is newer than, or diverges from, the latest release.' }
  }

  if (installed.source === 'manifest' && local && target) {
    result.files = diffManifests(local, target)
  } else {
    const files = { added: [], changed: [], deleted: [] }
    for (const file of comparison.files) {
      if (file.status === 'added' || file.status === 'copied') files.added.push(file.filename)
      else if (file.status === 'removed') files.deleted.push(file.filename)
      else if (file.status === 'renamed') {
        files.added.push(file.filename)
        if (typeof file.previous_filename === 'string') files.deleted.push(file.previous_filename)
      } else files.changed.push(file.filename)
    }
    result.files = files
    result.filesComplete = comparison.complete
  }
  result.maintenance.push(...maintenanceReasons(latest.body, changedPaths(result.files), { dataCompatible: target ? target.dataCompatible : undefined }))
  if (!result.filesComplete) result.maintenance.push('The change list is incomplete; the release has too many changes to review here.')
  return {
    ...result,
    status: 'available',
    message: result.filesComplete ? `Release ${latest.tag} is available.` : `Release ${latest.tag} is available, but its file list is incomplete.`,
  }
}

module.exports = {
  ASSETS, repository, fetchLatestRelease, loadReleaseAssets, compareCommits, verifyBaseline, loadApprovedRelease, checkRelease,
}
