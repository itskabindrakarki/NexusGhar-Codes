import multer from 'multer'
import { rateLimit } from 'express-rate-limit'
import { tx, env } from './db.js'
import { need, found, approved, opt, audit, current } from './core.js'
import { sealImage, revealImage } from './storage.js'

const kinds = ['portrait', 'passport', 'citizenship', 'license']
const receive = multer({
  storage: multer.memoryStorage(),
  limits: { files: 4, fileSize: 5 * 1024 * 1024, fields: 1, fieldSize: 8000 },
}).fields(kinds.map((name) => ({ name, maxCount: 1 })))
const limit = rateLimit({ windowMs: 600000, limit: 12, skip: () => env.NODE_ENV === 'test' })
// Authenticate before allocating the multipart buffers. Check the session again
// in the write transaction, since a request can take time to arrive.
async function preflight(req, _res, next) {
  const me = await tx((q) => current(q, req))
  need(
    me.role !== 'admin' && !approved(me) && me.status !== 'pending',
    409,
    'A review is pending or your profile is already approved.'
  )
  next()
}
export async function expireReviews() {
  return tx(async (q) => {
    await q.rows(`update profiles p set status='rejected',evidence='',review_note='Review expired. Please submit your photos again.'
    where status='pending' and exists(select from identity_files f where f.profile_id=p.id and expires_at<=now())`)
    await q.rows('delete from identity_files where expires_at<=now()')
    await q.rows('delete from contact_codes where expires_at<=now()')
  })
}
export function verificationRoutes(r) {
  r(
    'post',
    '/me/verification',
    'account',
    { evidence: opt(1500) },
    async (q) => {
      const files = q.req.files || {}
      need(
        files.portrait && kinds.slice(1).some((k) => files[k]),
        400,
        'Add a passport-size photo and at least one identity document.'
      )
      const owner = found(await q.one('select * from profiles where id=$1 for update', [q.uid]))
      need(
        owner.role !== 'admin' && !approved(owner) && owner.status !== 'pending',
        409,
        'A review is pending or your profile is already approved.'
      )
      for (const k of kinds) {
        if (!files[k]) continue
        const encrypted = await sealImage(files[k][0], k === 'portrait' ? 900 : 2400)
        await q.rows('insert into identity_files(profile_id,kind,content) values($1,$2,$3)', [
          q.uid,
          k,
          encrypted,
        ])
      }
      await q.rows(
        "update profiles set status='pending',evidence=$2,review_note='',expires_at=null where id=$1",
        [q.uid, q.b.evidence]
      )
      await audit(q, q.uid, 'verification.submitted', q.uid)
    },
    [limit, preflight, receive]
  )
  r('delete', '/me/verification', 'account', null, async (q) => {
    found(
      await q.one(
        "update profiles set status='new',evidence='',review_note='' where id=$1 and status='pending' returning id",
        [q.uid]
      )
    )
    await q.rows('delete from identity_files where profile_id=$1', [q.uid])
    await audit(q, q.uid, 'verification.withdrawn', q.uid)
  })
  r('get', '/admin/profiles/:id/identity', 'admin', null, async (q) => {
    const rows = await q.rows(
      `select f.kind, f.expires_at from identity_files f join active_profiles p on p.id=f.profile_id
   where p.id=$1 and p.status='pending' and f.expires_at>now() order by f.kind`,
      [q.id]
    )
    return rows
  })
  r('get', '/admin/profiles/:id/proof', 'admin', null, async (q) => {
    const kind = q.req.query.kind
    need(kinds.includes(kind), 400, 'Choose a document.')
    const row = found(
      await q.one(
        `select f.content from identity_files f join active_profiles p on p.id=f.profile_id
    where p.id=$1 and p.status='pending' and f.kind=$2 and f.expires_at>now()`,
        [q.id, kind]
      )
    )
    await audit(q, q.uid, 'verification.view.' + kind, q.id)
    return revealImage(row.content)
  })
}
