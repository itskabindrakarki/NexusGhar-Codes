import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { parseEnv } from 'node:util'

function stop(message) {
  console.error('\n' + message)
  process.exit(1)
}
function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', ...options })
  if (result.error) stop('Could not start ' + cmd + '. Check your installation and PATH.')
  if (result.status !== 0) process.exit(result.status || 1)
  return result.stdout
}
const npm = (...args) => run(process.execPath, [process.env.npm_execpath, ...args])
const sync = process.argv.includes('--sync-db-password')
const command = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const help =
  'Restore the .env from your last working project and keep its storage folder. ' +
  'The original FILE_KEY is needed for old uploads. Keep the Docker volume.\n' +
  'If the original .env is unavailable and you control this local database, run ' +
  command +
  ' run local -- --sync-db-password to change only the local nexus database password. ' +
  'Older copies will then need the matching database password.'

if (+process.versions.node.split('.')[0] < 24) stop('Use Node 24 or newer.')
if (process.env.NODE_ENV === 'production' || process.env.DATABASE_URL)
  stop('Use explicit setup commands with your own database.')
if (!fs.existsSync('.env') && !sync) {
  const volumes = run(
    'docker',
    ['volume', 'ls', '--quiet', '--filter', 'name=nexusghar-local_pgdata'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }
  )
  if (
    volumes.split(/\r?\n/).includes('nexusghar-local_pgdata') ||
    (fs.existsSync('storage') && fs.readdirSync('storage').length)
  )
    stop(
      'Existing local data found but this folder has no .env. No secrets were generated.\n' + help
    )
}
await import('./setup.js')
const settings = parseEnv(fs.readFileSync('.env', 'utf8'))
const url = settings.DATABASE_URL || ''
const match = /^postgresql:\/\/nexus:([a-z0-9]+)@127\.0\.0\.1:5434\/nexusghar$/i.exec(url)
if (settings.NODE_ENV !== 'development' || !match)
  stop('Custom .env detected. Please follow the manual setup in README.md.')
if (
  settings.POSTGRES_PASSWORD !== match[1] ||
  (process.env.POSTGRES_PASSWORD !== undefined && process.env.POSTGRES_PASSWORD !== match[1])
)
  stop(
    'The local POSTGRES_PASSWORD and DATABASE_URL do not agree. Check .env and any shell override before restarting.'
  )
if (
  sync &&
  (!/^[a-f0-9]{64}$/.test(match[1]) ||
    process.env.COMPOSE_FILE ||
    process.env.DOCKER_HOST ||
    (process.env.COMPOSE_PROJECT_NAME && process.env.COMPOSE_PROJECT_NAME !== 'nexusghar-local'))
)
  stop('Password recovery is limited to the default local NexusGhar Docker setup.')

const lock = createHash('sha256').update(fs.readFileSync('package-lock.json')).digest('hex')
const marker = 'node_modules/.nx-lock'
run('docker', ['compose', 'up', '-d', '--wait', 'db'])
if (!fs.existsSync(marker) || fs.readFileSync(marker, 'utf8') !== lock) {
  npm('ci', '--no-audit', '--no-fund')
  fs.writeFileSync(marker, lock)
}

// pg_isready checks server readiness. Exercise the same TCP login as the migration.
const { default: pg } = await import('pg')
async function login() {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 6000 })
  try {
    await client.connect()
    return true
  } catch (err) {
    if (err.code === '28P01') return false
    throw err
  } finally {
    await client.end().catch(() => {})
  }
}
if (!(await login())) {
  if (!sync)
    stop(
      'PostgreSQL rejected the local nexus password (28P01). Migrations have not started.\n' + help
    )
  const port = run('docker', ['compose', 'port', 'db', '5432'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim()
  if (port !== '127.0.0.1:5434') stop('Unexpected database port. No password was changed.')
  // Use the official image's local socket and psql password prompt. Never put
  // the password in command arguments, console output, or a SQL string.
  const reply = spawnSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'db',
      'psql',
      '-X',
      '-w',
      '-U',
      'nexus',
      '-d',
      'nexusghar',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      '\\password nexus',
    ],
    { input: match[1] + '\n' + match[1] + '\n', timeout: 20000, stdio: 'pipe' }
  )
  if (reply.status !== 0 || !(await login()))
    stop(
      'Could not confirm the local database login. Migrations have not started. Restore the original .env or check your Docker setup. Keep the database volume.'
    )
  console.log('Verified the local database login. Existing app account passwords are unchanged.')
}
npm('run', 'migrate')
console.log(
  '\nWhen Vite is ready, open http://localhost:5173/ to sign in or create your own account. Your data persists between runs.\n'
)
npm('run', 'dev')
