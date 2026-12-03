// Packages a tagged commit as a release that installs without Git.
//   VYNCOST_RELEASE_TAG=v1.2.3 VYNCOST_RELEASE_BODY="..." node scripts/package-release.mjs <repo> <output-dir>
// Produces vyncost-source.tar.gz (with release-version.json), vyncost-manifest.json and vyncost-sha256.txt.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'

const require = createRequire(import.meta.url)
const { hasDataMarker, VERSION_FILE } = require('../lib/update-policy.js')
const { ASSETS } = require('../lib/update-source.js')
const { validateManifest } = require('../lib/update-manifest.js')

const [repository, outputDir] = process.argv.slice(2)
const tag = process.env.VYNCOST_RELEASE_TAG
if (!repository || !outputDir || !tag) {
  throw new Error('Usage: VYNCOST_RELEASE_TAG=<tag> [VYNCOST_RELEASE_BODY=<notes>] node scripts/package-release.mjs <repository> <output-dir>')
}

const root = realpathSync(repository)
const output = resolve(outputDir)
const staging = mkdtempSync(join(tmpdir(), 'vyncost-release-'))
const sha256 = content => createHash('sha256').update(content).digest('hex')

function hashFiles(source, directory = source, files = {}) {
  for (const name of readdirSync(directory).sort()) {
    const file = join(directory, name)
    const info = lstatSync(file)
    if (info.isDirectory()) hashFiles(source, file, files)
    else if (info.isFile()) {
      files[relative(source, file).split(sep).join('/')] = {
        sha256: sha256(readFileSync(file)), size: info.size, executable: Boolean(info.mode & 0o111),
      }
    } else {
      throw new Error(`Release packages cannot contain symlinks or special files: ${relative(source, file)}`)
    }
  }
  return files
}

try {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const commit = git('rev-parse', '--verify', 'HEAD^{commit}')
  const tagged = git('rev-parse', '--verify', `refs/tags/${tag}^{commit}`)
  if (tagged !== commit) throw new Error(`Tag ${tag} does not point to the checked-out commit`)
  const date = git('show', '-s', '--format=%cI', commit)
  const archive = join(staging, 'source.tar')
  const source = join(staging, 'source')
  mkdirSync(source)
  git('archive', '--format=tar', `--output=${archive}`, commit)
  execFileSync('tar', ['-xf', archive, '-C', source], { stdio: 'inherit' })
  if (existsSync(join(source, VERSION_FILE))) throw new Error(`${VERSION_FILE} must not be committed`)
  const manifest = {
    schema: 1,
    product: 'vyncost',
    tag,
    commit,
    date,
    dataCompatible: hasDataMarker(process.env.VYNCOST_RELEASE_BODY || ''),
    files: hashFiles(source),
  }
  validateManifest(manifest)
  const text = JSON.stringify(manifest) + '\n'
  writeFileSync(join(source, VERSION_FILE), text, { flag: 'wx', mode: 0o644 })
  mkdirSync(output, { recursive: true })
  const packageFile = join(output, ASSETS.package)
  const manifestFile = join(output, ASSETS.manifest)
  writeFileSync(manifestFile, text, { flag: 'wx' })
  execFileSync('tar', ['-czf', packageFile, '-C', source, '.'], { stdio: 'inherit' })
  const sums = [ASSETS.package, ASSETS.manifest].map(name => `${sha256(readFileSync(join(output, name)))}  ${name}`).join('\n') + '\n'
  writeFileSync(join(output, ASSETS.checksums), sums, { flag: 'wx' })
  console.log(`Packaged ${tag} (${commit}), ${Object.keys(manifest.files).length} files, data compatible: ${manifest.dataCompatible}`)
} finally {
  rmSync(staging, { recursive: true, force: true })
}
