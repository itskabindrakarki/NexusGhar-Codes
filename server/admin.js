import { moderationRoutes } from './moderation.js'
import { z } from 'zod'
import { id, need, found, text, audit, notify } from './core.js'
export function adminRoutes(r) {
  moderationRoutes(r)
  r('get', '/admin', 'admin', null, async (q) => ({
    // Count only active member logins, excluding staff and reserved profiles.
    registrations: await q.rows(`with members as (
      select a.id,p.role,(a.created_at at time zone 'Asia/Kathmandu')::date joined
      from accounts a join profiles p on p.account_id=a.id where not a.suspended and
      a.verified_at is not null and p.role<>'admin'
    ) select greatest(joined,(now() at time zone 'Asia/Kathmandu')::date-30) as day,
      role,count(*)::int total from members group by 1,2 order by 1`),
    companies:
      await q.rows(`select s.id,s.name,s.stage,s.category,s.city,s.visibility,p.name founder,
      s.created_at from startups s join active_profiles p on p.id=s.owner_id where not s.is_company and not s.archived order by s.id desc limit 250`),
    users: await q.rows(
      `select p.id,p.role,p.name,p.status,p.city,p.heading,p.evidence,p.review_note,p.expires_at,a.email,a.phone,a.suspended,a.created_at,a.verified_at from profiles p join accounts a on a.id=p.account_id where not a.suspended and p.role<>'admin' order by (p.id=$1) desc,(p.status='pending') desc,p.id desc limit 250`,
      [q.req.query.profile ? id.parse(q.req.query.profile) : 0]
    ),
    counts:
      await q.one(`select (select count(*) from accounts a where not a.suspended and a.verified_at is not null and exists(select from profiles where account_id=a.id and role<>'admin')) accounts,(select count(*) from startups s join active_profiles p on p.id=s.owner_id where not s.is_company and not s.archived) startups,
 (select count(*) from active_profiles where status='pending') pending,(select count(*) from reports r join active_profiles ar on ar.id=r.reporter where r.state='open') reports`),
    reports: await q.rows(
      `select r.*,p.body from reports r join active_profiles ar on ar.id=r.reporter left join posts p on p.id=r.post_id order by r.id desc limit 100`
    ),
    deals: await q.rows(
      `select d.*,s.name from deals d join connections c on c.id=d.connection_id join startups s on c.startup_id=s.id join active_profiles ap on ap.id=c.sender_id join active_profiles bp on bp.id=c.recipient_id where d.state in ('under_review','confirmed','rejected') order by d.updated_at desc limit 100`
    ),
    audit: await q.rows(
      'select a.*,p.name from audit a join active_profiles p on p.id=a.actor order by a.id desc limit 50'
    ),
  }))
  r(
    'patch',
    '/admin/profiles/:id',
    'admin',
    { status: z.enum(['approved', 'rejected', 'revoked']), reason: text(500) },
    async (q) => {
      const p = found(
        await q.one(
          "select * from profiles where id=$1 and role<>'admin' and id in(select id from active_profiles) for update",
          [q.id]
        )
      )
      need(
        q.b.status === 'revoked' ? p.status === 'approved' : p.status === 'pending',
        409,
        'This review is no longer pending.'
      )
      if (q.b.status === 'approved') {
        const files = await q.one(
          `select bool_or(kind='portrait') photo,bool_or(kind<>'portrait') proof from identity_files where profile_id=$1 and expires_at>now()`,
          [q.id]
        )
        need(
          files.photo && files.proof,
          409,
          'A current portrait and identity document are required.'
        )
      }
      await q.rows('delete from identity_files where profile_id=$1', [q.id])
      await q.rows(
        `update profiles set evidence='',status=$2,review_note=$3,expires_at=case when $2='approved' then now()+interval '365 days' else null end where id=$1`,
        [q.id, q.b.status, q.b.reason]
      )
      if (q.b.status === 'revoked') {
        await q.rows(
          'update grants set revoked_at=now() where recipient_id=$1 or document_id in(select id from documents where owner_id=$1)',
          [q.id]
        )
        await q.rows(`update startups set funding=false where owner_id=$1`, [q.id])
        await q.rows(
          `update connections set status='closed' where $1 in(sender_id,recipient_id) and kind in ('mentoring','investment','access') and status in ('pending','accepted')`,
          [q.id]
        )
      }
      await notify(q, q.id, 'Verification ' + q.b.status, '/profile')
      await audit(q, q.uid, 'profile.' + q.b.status, q.id)
    }
  )
  r(
    'patch',
    '/admin/reports/:id',
    'admin',
    { action: z.enum(['hidden', 'dismissed']) },
    async (q) => {
      const rep = found(
        await q.one("update reports set state=$2 where id=$1 and state='open' returning post_id", [
          q.id,
          q.b.action,
        ])
      )
      if (q.b.action === 'hidden')
        await q.rows('update posts set hidden=true where id=$1', [rep.post_id])
      await audit(q, q.uid, 'report.' + q.b.action, q.id)
    }
  )
  r(
    'patch',
    '/admin/deals/:id',
    'admin',
    { state: z.enum(['confirmed', 'rejected']) },
    async (q) => {
      found(
        await q.one(
          "update deals set state=$2,reviewed_by=$3,updated_at=now() where connection_id=$1 and state='under_review' and founder_npr=investor_npr returning connection_id",
          [q.id, q.b.state, q.uid]
        )
      )
      const c = await q.one('select * from connections where id=$1', [q.id])
      for (const uid of [c.sender_id, c.recipient_id])
        await notify(q, uid, 'Funding report ' + q.b.state, '/requests?focus=' + q.id)
      await audit(q, q.uid, 'deal.' + q.b.state, q.id)
    }
  )
}
