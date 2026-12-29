import '../server/index.js'
import { spec } from '../server/core.js'
import { pool } from '../server/db.js'
import { mkdir, writeFile } from 'node:fs/promises'
await mkdir('docs', { recursive: true })
await writeFile('docs/openapi.json', JSON.stringify(spec, null, 2) + '\n')
console.log(`Wrote ${Object.keys(spec.paths).length} paths to docs/openapi.json`)
await pool.end()
