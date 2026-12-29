import pg from 'pg'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
const { NX_UI_SCHEMA: schema, NX_UI_PASSWORD, TEST_DATABASE_URL: url } = process.env
if (
  !url ||
  !new URL(url).pathname.endsWith('_test') ||
  !/^browser_[0-9a-f]{20}$/.test(schema) ||
  !NX_UI_PASSWORD ||
  process.env.NODE_ENV === 'production' ||
  !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)
)
  throw Error('Use npm run test:ui with a dedicated local test database.')
const master = new pg.Client({ connectionString: url })
await master.connect()
await master.query(`create schema ${schema}`)
Object.assign(process.env, {
  DATABASE_URL: url,
  PGOPTIONS: `-c search_path=${schema}`,
  NODE_ENV: 'test',
  SMTP_URL: '',
  MAIL_FROM: '',
  UPLOAD_DIR: `.local/${schema}/uploads`,
  LOCAL_OUTBOX: `.local/${schema}/mail`,
})
let pool,
  server,
  stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  server?.close()
  server?.closeAllConnections()
  await pool?.end()
  await master.query(`drop schema ${schema} cascade`)
  await master.end()
  await fs.rm('.local/' + schema, { recursive: true, force: true })
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop)
try {
  for (const file of ['database/migrate.js', 'tests/fixtures.js'])
    execFileSync(process.execPath, [file], { stdio: 'inherit' })
  const { app } = await import('../server/index.js')
  pool = (await import('../server/db.js')).pool
  server = app.listen(+process.env.PORT, '127.0.0.1')
} catch (e) {
  await stop()
  throw e
}
