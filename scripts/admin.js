import { env, tx, pool } from '../server/db.js'
import { hashPassword } from '../server/auth.js'
import { z } from 'zod'
import { createInterface } from 'node:readline/promises'
let inputEmail = process.argv[2],
  inputName = process.argv[3]
if (!inputEmail) {
  if (!process.stdin.isTTY) throw Error('Supply an admin email and name after npm run admin --')
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    console.log('Use a separate email address that is not already registered.')
    inputEmail = await rl.question('Admin email address: ')
    inputName = await rl.question('Display name: ')
  } finally {
    rl.close()
  }
}
const email = z.email().max(254).parse(inputEmail.trim().toLowerCase())
const name = z
  .string()
  .trim()
  .min(2)
  .max(90)
  .parse(inputName?.trim() || 'Administrator')
if (!process.stdin.isTTY && !env.ADMIN_PASSWORD)
  throw Error('Set ADMIN_PASSWORD for one run, or run in a terminal.')
async function ask() {
  if (env.ADMIN_PASSWORD) return env.ADMIN_PASSWORD
  return new Promise((resolve) => {
    const input = process.stdin
    let s = ''
    process.stdout.write('New admin password (hidden, at least 16 characters): ')
    input.setRawMode(true)
    input.resume()
    input.setEncoding('utf8')
    const read = (chunk) => {
      for (const c of chunk) {
        if (c === '\u0003') process.exit(130)
        if (c === '\r' || c === '\n') {
          input.setRawMode(false)
          input.off('data', read)
          input.pause()
          console.log()
          resolve(s)
          return
        }
        if (c === '\u007f' || c === '\b') s = s.slice(0, -1)
        else s += c
      }
    }
    input.on('data', read)
  })
}
try {
  const password = await ask()
  if (password.length < 16 || Buffer.byteLength(password) > 72)
    throw Error('Use 16 to 72 UTF-8 bytes with at least 16 characters.')
  await tx(async (q) => {
    const a = await q.one(
      'insert into accounts(email,password_hash,verified_at) values($1,$2,now()) returning id',
      [email, await hashPassword(password)]
    )
    const p = await q.one(
      "insert into profiles(account_id,name,role,status) values($1,$2,'admin','approved') returning id",
      [a.id, name]
    )
    await q.rows("insert into audit(actor,action,subject) values($1,'admin.created',$2)", [
      p.id,
      String(p.id),
    ])
  })
  console.log('Staff account created for', email)
  console.log('Open ' + env.APP_ORIGIN + '/login/admin')
} catch (e) {
  if (e.code === '23505') {
    console.error('This email is already registered. Use a separate address for the administrator.')
    process.exitCode = 1
  } else throw e
} finally {
  await pool.end()
}
