import fs from 'node:fs'
import { randomBytes } from 'node:crypto'
for (const dir of ['storage', '.local']) fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
if (fs.existsSync('.env')) console.log('Kept existing .env')
else {
  let s = fs.readFileSync('.env.example', 'utf8')
  for (const key of ['DB', 'JWT', 'KEY'])
    s = s.replaceAll('GENERATE_' + key, randomBytes(32).toString('hex'))
  if (process.platform === 'linux' && process.getuid?.() > 0)
    s += '\nNX_UID=' + process.getuid() + '\nNX_GID=' + process.getgid() + '\n'
  fs.writeFileSync('.env', s, { flag: 'wx', mode: 0o600 })
  console.log('Created .env with random local secrets. Keep this file private.')
}
