import { readdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tx, pool } from '../server/db.js'
export async function migrate() {
  const dir = new URL('./migrations/', import.meta.url)
  await tx(async ({ one, rows }) => {
    await one('select pg_advisory_xact_lock(87425)')
    await rows(
      'create table if not exists migrations (name text primary key,checksum text not null,applied_at timestamptz default now())'
    )
    for (const name of (await readdir(dir)).filter((x) => x.endsWith('.sql')).sort()) {
      const sql = (await readFile(new URL(name, dir), 'utf8')).replace(/\r\n/g, '\n')
      const sum = createHash('sha256').update(sql).digest('hex')
      const prior = await one('select * from migrations where name=$1', [name])
      if (prior) {
        if (sum !== prior.checksum) throw Error('Modified migration ' + name)
        continue
      }
      await rows(sql)
      await rows('insert into migrations(name,checksum) values($1,$2)', [name, sum])
      console.log('Applied', name)
    }
  })
}
if (import.meta.main)
  try {
    await migrate()
  } finally {
    await pool.end()
  }
