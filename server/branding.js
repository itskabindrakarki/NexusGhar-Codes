import multer from 'multer'
import { tx } from './db.js'
import { current, need, found } from './core.js'
import { listing } from './access.js'
import { sealImage, revealImage } from './storage.js'

// Ordinary JSON writes continue to work. The multipart variant atomically
// commits validated listing data together with a single encrypted logo.
const receive = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 5 * 1024 * 1024, fields: 1, fieldSize: 65536 },
}).single('logo')
export async function withLogo(req, res, next) {
  if (!req.is('multipart/form-data')) return next()
  const member = await tx((q) => current(q, req))
  need(member.role === 'general')
  receive(req, res, (err) => {
    if (err) return next(err)
    try {
      need(
        req.file && typeof req.body?.values === 'string',
        400,
        'Include listing details and a logo.'
      )
      req.body = JSON.parse(req.body.values)
      next()
    } catch (e) {
      next(e instanceof SyntaxError ? Object.assign(e, { type: 'entity.parse.failed' }) : e)
    }
  })
}
export const logoVersion =
  '(select version from startup_logos where startup_id=s.id) as logo_version'
export async function draftLogo(q) {
  need(!(q.b.removeLogo && q.req.file), 400, 'Either replace or remove the logo.')
  return q.req.file ? sealImage(q.req.file, 640) : null
}
export async function saveLogo(q, sid, original) {
  const content = await draftLogo(q)
  if (q.b.removeLogo) {
    await q.rows('delete from startup_logos where startup_id=$1', [sid])
  } else if (content || original) {
    await q.rows(
      `insert into startup_logos(startup_id,content) values($1,$2)
    on conflict(startup_id) do update set content=excluded.content, version=default`,
      [sid, content || original]
    )
  }
}
export function brandingRoutes(r) {
  r('get', '/my-draft/logo', 'general', null, async (q) => {
    const row = found(
      await q.one('select logo from startup_drafts where owner_id=$1 and logo is not null', [q.uid])
    )
    return revealImage(row.logo)
  })
  r('get', '/startups/:id/logo', 'member', null, async (q) => {
    const s = await listing(q, q.id)
    found(await q.one('select id from directory where id=$1', [s.owner_id]))
    need(!s.archived || s.owner_id === q.uid)
    return revealImage(
      found(await q.one('select content from startup_logos where startup_id=$1', [q.id])).content
    )
  })
  r('get', '/showcase/:id/logo', 'public', null, async (q) => {
    const item = found(
      await q.one(
        `select l.content from startup_logos l join startups s on l.startup_id=s.id
    join directory owner on owner.id=s.owner_id where s.id=$1 and s.showcase and not s.archived and s.visibility='public'`,
        [q.id]
      )
    )
    return revealImage(item.content)
  })
  r('get', '/admin/startups/:id/logo', 'admin', null, async (q) => {
    return revealImage(
      found(await q.one('select content from startup_logos where startup_id=$1', [q.id])).content
    )
  })
}
