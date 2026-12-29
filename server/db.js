import dotenv from 'dotenv'
import pg from 'pg'
dotenv.config({ quiet: true })
export const env = process.env,
  prod = env.NODE_ENV === 'production'
if (!env.DATABASE_URL || env.DATABASE_URL.includes('GENERATE_'))
  throw Error('Run npm run setup or set DATABASE_URL first.')
pg.types.setTypeParser(1082, (v) => v)
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 12,
  connectionTimeoutMillis: 6000,
  statement_timeout: 15000,
})
pool.on('error', (e) => console.error('Database connection failure', e.code))
export function methods(c) {
  const rows = async (sql, args = []) => (await c.query(sql, args)).rows
  const one = async (...args) => (await rows(...args))[0]
  return { one, rows }
}
export const db = methods(pool)
export async function tx(fn) {
  const c = await pool.connect()
  try {
    await c.query('BEGIN')
    const value = await fn(methods(c))
    await c.query('COMMIT')
    return value
  } catch (error) {
    await c.query('ROLLBACK')
    throw error
  } finally {
    c.release()
  }
}
