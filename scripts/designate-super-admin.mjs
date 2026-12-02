import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { appendAuditEvent } = require('../lib/audit-log.js')

function main() {
  const [address, confirmation, ...extra] = process.argv.slice(2)
  const email = address?.trim().toLowerCase()
  if (!email || confirmation !== '--confirm-app-stopped' || extra.length) {
    throw new Error('Stop all VynCost processes, then run: node scripts/designate-super-admin.mjs <admin-email> --confirm-app-stopped')
  }

  const file = path.join(process.cwd(), 'data', 'users.json')
  const stat = lstatSync(file)
  if (!stat.isFile()) throw new Error('The user store must be a regular file.')
  const original = readFileSync(file, 'utf8')
  const users = JSON.parse(original)
  if (!Array.isArray(users)) throw new Error('Invalid user store.')

  const matches = users.filter(user => typeof user?.email === 'string' && user.email.toLowerCase() === email)
  if (matches.length !== 1 || matches[0].role !== 'admin' || matches[0].active === false) {
    throw new Error('Exactly one active admin with that email must exist.')
  }
  const target = matches[0]
  const designated = users.filter(user => user?.superAdmin === true)
  if (designated.length > 1 || (designated.length === 1 && designated[0] !== target)) {
    throw new Error('A different or multiple super-admins are already designated. Resolve this before proceeding.')
  }
  if (target.superAdmin === true) {
    console.log('The selected admin is already the super-admin.')
    return
  }

  target.superAdmin = true
  const temporary = `${file}.${randomUUID()}.tmp`
  try {
    writeFileSync(temporary, JSON.stringify(users, null, 2), { encoding: 'utf8', mode: stat.mode & 0o777, flag: 'wx' })
    if (readFileSync(file, 'utf8') !== original) throw new Error('The user store changed; stop the app before trying again.')
    renameSync(temporary, file)
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary)
  }

  const actor = process.env.SUDO_USER || process.env.USER || process.env.USERNAME || 'system'
  if (!appendAuditEvent({ action: 'user-super-admin-designated', actor, target: target.email })) {
    throw new Error('The super-admin was designated, but the audit event could not be recorded.')
  }
  console.log('The selected admin is now the super-admin.')
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unable to designate the super-admin.')
  process.exitCode = 1
}
