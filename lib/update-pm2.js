// PM2/npm runtime operations for the update worker. The application identity is verified
// against PM2 before every operation so an unrelated process is never stopped or restarted.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { isDeepStrictEqual } = require('node:util')

const HEALTH_PATH = '/api/settings/release/health'
const START_SCRIPT = /^next start(?: (?:-p|--port) \d{1,5})?$/

function findNodeCli(name, environment = process.env) {
  const search = (environment.PATH || '').split(path.delimiter).filter(Boolean)
  for (const directory of search) {
    const candidate = process.platform === 'win32'
      ? path.join(directory, 'node_modules', name, 'bin', name === 'npm' ? 'npm-cli.js' : 'pm2')
      : path.join(directory, name)
    try {
      const resolved = fs.realpathSync(candidate)
      if (!fs.statSync(resolved).isFile()) continue
      const firstLine = fs.readFileSync(resolved, 'utf8').split('\n', 1)[0]
      if (/^#!.*\bnode(?:\s|$)/.test(firstLine)) return resolved
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error
    }
  }
  throw new Error(`${name} Node CLI is unavailable`)
}

/** Port the production server listens on: explicit override, `next start -p`, then PORT. */
function applicationPort(root, environment = process.env) {
  if (environment.VYNCOST_UPDATE_PORT) return Number(environment.VYNCOST_UPDATE_PORT)
  try {
    const start = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts.start
    const match = / (?:-p|--port) (\d{1,5})$/.exec(start || '')
    if (match) return Number(match[1])
  } catch {
    // Fall back to the environment below.
  }
  return Number(environment.PORT || 3000)
}

/** Environment for child builds without the parent's Next.js/PM2 process internals. */
function buildEnvironment(environment = process.env) {
  const result = {}
  for (const [key, value] of Object.entries(environment)) {
    if (/^(__NEXT|NEXT_PRIVATE|__TURBOPACK|TURBOPACK|pm_|PM2_USAGE)/i.test(key) ||
        ['pm_id', 'name', 'unique_id', 'status', 'NODE_APP_INSTANCE', 'axm_actions', 'axm_monitor', 'axm_options',
          'axm_dynamic', 'vizion_running', 'km_link', 'restart_time', 'exit_code', 'created_at', 'version',
          'unstable_restarts', 'instances', 'exec_mode', 'exec_interpreter', 'autorestart', 'args', 'namespace'].includes(key)) continue
    result[key] = value
  }
  result.NODE_ENV = 'production'
  result.NEXT_TELEMETRY_DISABLED = '1'
  return result
}

function createRuntime(options) {
  const root = fs.realpathSync(options.root)
  const { appName, appId, approvedPid, port } = options
  if (typeof appName !== 'string' || !/^[A-Za-z0-9._-]{1,64}$/.test(appName) ||
      !Number.isSafeInteger(appId) || appId < 0 || !Number.isSafeInteger(approvedPid) || approvedPid <= 0 ||
      !Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid PM2 application identity')
  }
  const pm2 = options.pm2Cli || findNodeCli('pm2')
  const npm = options.npmCli || findNodeCli('npm')
  const realOrNull = file => {
    try { return fs.realpathSync(file) } catch { return null }
  }
  const npmReal = realOrNull(npm)
  const nextReal = realOrNull(path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next'))
  const invoke = options.invoke || ((cli, args, timeout, env) => execFileSync(process.execPath, [cli, ...args], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout, maxBuffer: 32 * 1024 * 1024, env: env || process.env,
  }))
  const pause = options.pause || (milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)))
  const probe = options.probe || (async () => {
    if (typeof options.healthToken !== 'string' || !/^[a-f0-9]{64}$/.test(options.healthToken)) {
      throw new Error('Update health token is unavailable')
    }
    const response = await fetch(`http://127.0.0.1:${port}${HEALTH_PATH}`, {
      headers: { 'X-Vyncost-Update-Token': options.healthToken },
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return null
    return response.json()
  })

  function matchesInstallation(item) {
    if (!item.pm2_env || item.pm2_env.exec_mode !== 'fork_mode') return false
    if (realOrNull(item.pm2_env.pm_cwd) !== root) return false
    const execPath = realOrNull(item.pm2_env.pm_exec_path)
    const args = item.pm2_env.args
    if (!execPath || !Array.isArray(args)) return false
    if (nextReal && execPath === nextReal) return args[0] === 'start'
    if (!npmReal || execPath !== npmReal) return false
    if (!isDeepStrictEqual(args, ['start']) && !isDeepStrictEqual(args, ['run', 'start'])) return false
    try {
      return START_SCRIPT.test(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts.start)
    } catch {
      return false
    }
  }

  function app() {
    let processes
    try {
      processes = JSON.parse(invoke(pm2, ['jlist'], 30000))
    } catch (error) {
      throw new Error('Unable to inspect PM2 processes', { cause: error })
    }
    if (!Array.isArray(processes)) throw new Error('Invalid PM2 process list')
    const found = processes.filter(item => item && item.pm_id === appId)
    if (found.length !== 1 || found[0].name !== appName || !matchesInstallation(found[0])) {
      throw new Error('PM2 application identity does not match the installation')
    }
    return found[0]
  }

  async function waitForStatus(expected) {
    for (let attempt = 0; attempt < 30; attempt++) {
      if (app().pm2_env.status === expected) return
      await pause(1000)
    }
    throw new Error(`PM2 did not reach ${expected} status`)
  }

  function buildDirectory() {
    const current = path.join(root, '.next')
    const stat = fs.lstatSync(current)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('The existing build cannot be backed up safely')
    return { current, stat }
  }

  return {
    async check(baseCommit) {
      const item = app()
      if (item.pm2_env.status !== 'online') throw new Error('The application is not online')
      let health
      try {
        health = await probe()
      } catch (error) {
        throw new Error('The approved application instance did not answer its health check', { cause: error })
      }
      if (!health || health.pid !== approvedPid || health.commit !== baseCommit) {
        throw new Error('The running application changed since the update was approved')
      }
      const { stat } = buildDirectory()
      if (stat.dev !== fs.statSync(root).dev) throw new Error('The existing build cannot be backed up safely')
    },
    async stop() {
      if (app().pm2_env.status === 'stopped') return
      invoke(pm2, ['stop', String(appId)], 30000)
      await waitForStatus('stopped')
    },
    async backupBuild(backupDir) {
      const { current, stat } = buildDirectory()
      if (stat.dev !== fs.statSync(backupDir).dev) throw new Error('The existing build cannot be backed up safely')
      fs.renameSync(current, path.join(backupDir, 'previous-build'))
    },
    async build() {
      try {
        invoke(npm, ['run', 'build'], 20 * 60 * 1000, buildEnvironment())
      } catch (error) {
        if (error.code === 'ETIMEDOUT' || error.signal) {
          const uncertain = new Error('Build termination could not be confirmed; manual recovery is required', { cause: error })
          uncertain.manualRecoveryRequired = true
          throw uncertain
        }
        const output = `${error.stdout || ''}\n${error.stderr || ''}`.trim().split('\n').slice(-15).join('\n')
        throw new Error(`Application build failed${output ? `:\n${output}` : ''}`, { cause: error })
      }
    },
    async start() {
      app()
      try {
        invoke(pm2, ['restart', String(appId)], 30000)
      } catch (error) {
        if (error.code === 'ETIMEDOUT' || error.signal) {
          const uncertain = new Error('PM2 restart could not be confirmed; manual recovery is required', { cause: error })
          uncertain.manualRecoveryRequired = true
          throw uncertain
        }
        throw error
      }
    },
    async healthy(commit) {
      for (let attempt = 0; attempt < 90; attempt++) {
        const item = app()
        if (item.pm2_env.status === 'online') {
          try {
            const health = await probe()
            if (health && health.commit === commit && Number.isSafeInteger(health.pid) && health.pid !== approvedPid) return true
          } catch {
            // The app may still be starting; the timeout is reported below.
          }
        }
        await pause(1000)
      }
      return false
    },
    async restoreBuild(backupDir) {
      const previous = path.join(backupDir, 'previous-build')
      const oldStat = fs.lstatSync(previous)
      if (!oldStat.isDirectory() || oldStat.isSymbolicLink()) throw new Error('Previous build backup is invalid')
      const current = path.join(root, '.next')
      try {
        const stat = fs.lstatSync(current)
        if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Failed build directory is invalid')
        fs.renameSync(current, path.join(backupDir, 'failed-build'))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
      fs.renameSync(previous, current)
    },
  }
}

module.exports = { HEALTH_PATH, findNodeCli, applicationPort, buildEnvironment, createRuntime }
