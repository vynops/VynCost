// Shared release policy used by the read-only check, verification and the update worker.
const DATA_MARKER = 'VYNCOST_DATA_COMPATIBLE: true'
const VERSION_FILE = 'release-version.json'

function hasDataMarker(body) {
  return /^VYNCOST_DATA_COMPATIBLE: true\r?$/m.test(typeof body === 'string' ? body : '')
}

function isUnsafePath(path) {
  if (typeof path !== 'string' || !path) return true
  return path.startsWith('/') || path.includes('\\') || path.includes(':') || path.includes('\0') ||
    path.split('/').some(part => !part || part === '.' || part === '..')
}

function isDependencyPath(path) {
  return /(^|\/)(package(?:-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|\.npmrc|\.nvmrc|\.node-version)$/i.test(path)
}

function isMigrationPath(path) {
  return /(^|\/)(migrations?|migrate)(\/|[._-]|$)/i.test(path)
}

function isProtectedPath(path) {
  return /(^|\/)(data|node_modules|\.git|\.next|\.vyncost-updater)(\/|$)/i.test(path) ||
    /(^|\/)(\.env(?:\..*)?|users\.json|accounts\.json|settings\.json|copilot-usage\.json|[^/]*\.(?:jsonl|key|pem|ppk|p12|pfx))$/i.test(path) ||
    path.toLowerCase() === VERSION_FILE
}

/** Returns reasons that block automatic installation; an empty list means policy allows it. */
function maintenanceReasons(releaseBody, paths, options = {}) {
  const reasons = []
  if (!hasDataMarker(releaseBody) || options.dataCompatible === false) {
    reasons.push('The publisher has not confirmed compatibility with existing client data.')
  }
  if (paths.some(isDependencyPath)) reasons.push('Dependency or package changes require separate maintenance.')
  if (paths.some(isMigrationPath)) reasons.push('Migration changes require separate maintenance.')
  if (paths.some(path => isUnsafePath(path) || isProtectedPath(path))) {
    reasons.push('Protected client data, configuration, secrets or unsafe paths require separate maintenance.')
  }
  return reasons
}

module.exports = { DATA_MARKER, VERSION_FILE, hasDataMarker, isUnsafePath, isDependencyPath, isMigrationPath, isProtectedPath, maintenanceReasons }
