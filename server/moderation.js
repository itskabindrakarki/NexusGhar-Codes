import { z } from 'zod'
import { need, found, text, notify } from './core.js'
import { endSharing } from './startups.js'
import { logoVersion } from './branding.js'
import { pagination } from './access.js'

const reason = text(400)
async function record(q, action, label) {
  await q.rows('insert into audit(actor,action,subject,reason) values($1,$2,$3,$4)', [
    q.uid,
    action,
    `${label} (#${q.id})`,
    q.b.reason,
  ])
}
function search(q) {
  const [limit, offset] = pagination(q)
  return [
    String(q.req.query.q || '')
      .slice(0, 100)
      .trim(),
    String(q.req.query.view || 'all'),
    limit + 1,
    offset,
  ]
}
async function records(q, sql) {
  const args = search(q)
  const list = await q.rows(sql, args)
  return { items: list.slice(0, args[2] - 1), more: list.length === args[2] }
}
export function moderationRoutes(r) {
  r('get', '/admin/startups', 'admin', null, (q) =>
    records(
      q,
      `select s.id,s.name,s.is_company,s.category,s.city,s.stage,s.visibility,s.summary,s.showcase,
 s.archived,s.removed_at,s.funding,p.name founder,${logoVersion},
 (select count(*)::int from openings o where o.startup_id=s.id and o.open) roles,
 (select count(*)::int from memberships m where m.startup_id=s.id and m.ended_at is null) members,
 (select count(*)::int from connections c where c.startup_id=s.id and c.status in ('accepted','pending','shortlisted')) connections
 from startups s join profiles p on p.id=s.owner_id join accounts a on a.id=p.account_id
 where (not a.suspended or a.staff_suspended or a.legacy_owner is not null)
 and ($1='' or position(lower($1) in lower(concat_ws(' ',s.name,p.name,s.category,s.city)))>0)
 and ($2='all' or ($2='company' and s.is_company) or ($2='startup' and not s.is_company) or ($2='listed' and not s.archived) or ($2='homepage' and s.showcase)
 or ($2='archived' and s.archived and s.removed_at is null) or ($2='removed' and s.removed_at is not null))
 order by s.id desc limit $3 offset $4`
    )
  )
  r('get', '/admin/accounts', 'admin', null, (q) =>
    records(
      q,
      `select p.id,p.name,p.role,p.city,p.status,p.expires_at,p.heading,a.email,a.phone,a.suspended,a.verified_at
 from profiles p join accounts a on a.id=p.account_id
 where p.role<>'admin' and (not a.suspended or a.staff_suspended) and a.legacy_owner is null
 and ($1='' or position(lower($1) in lower(concat_ws(' ',p.name,a.email,a.phone,p.city)))>0)
 and ($2='all' or ($2='suspended' and a.staff_suspended) or ($2=p.role and not a.suspended))
 order by p.id desc limit $3 offset $4`
    )
  )
  r(
    'patch',
    '/admin/startups/:id',
    'admin',
    { action: z.enum(['remove', 'restore', 'unlist', 'closeRoles']), reason },
    async (q) => {
      const s = found(await q.one('select * from startups where id=$1 for update', [q.id]))
      const { action } = q.b
      need(
        action === 'restore' ? !!s.removed_at : !s.removed_at,
        409,
        'This record has changed. Refresh the list.'
      )
      if (action === 'restore') {
        // Return control to the founder. Never automatically republish or reopen grants.
        await q.rows('update startups set removed_at=null where id=$1', [s.id])
      } else if (action === 'remove') {
        await q.rows(
          'update startups set removed_at=now(), archived=true, funding=false, showcase=false where id=$1',
          [s.id]
        )
        await endSharing(q, s.id, true)
        await q.rows(
          "update meetings set status='cancelled' where status in ('proposed','confirmed') and connection_id in (select id from connections where startup_id=$1)",
          [s.id]
        )
        await q.rows('update openings set open=false where startup_id=$1', [s.id])
        await q.rows('delete from profile_features where startup_id=$1', [s.id])
      } else if (action === 'unlist') {
        need(s.showcase, 409, 'This startup is already off the homepage.')
        await q.rows('update startups set showcase=false where id=$1', [s.id])
      } else {
        need(!s.archived, 409, 'This startup has been archived.')
        const closed = await q.rows(
          'update openings set open=false where startup_id=$1 and open returning id',
          [s.id]
        )
        need(closed.length, 409, 'No roles are open.')
        await q.rows(
          `update connections set status='closed',updated_at=now() where startup_id=$1 and kind in ('application','invitation') and status in ('pending','shortlisted')`,
          [s.id]
        )
      }
      const messages = {
        remove: 'Staff removed this startup',
        restore: 'Staff returned this startup to your archive. Review it before restoring',
        unlist: 'Staff removed the homepage feature',
        closeRoles: 'Staff closed recruitment for this startup',
      }
      const message = s.is_company
        ? messages[action].replace('startup', 'company')
        : messages[action]
      await notify(
        q,
        s.owner_id,
        s.name + ' · ' + message + '. ' + q.b.reason,
        s.is_company ? '/companies' : '/mine'
      )
      await record(q, (s.is_company ? 'company.' : 'startup.') + action, s.name)
    }
  )
  r(
    'patch',
    '/admin/accounts/:id',
    'admin',
    { action: z.enum(['suspend', 'reinstate']), reason },
    async (q) => {
      const suspend = q.b.action === 'suspend'
      const target = found(
        await q.one(
          `select a.id,a.suspended,a.staff_suspended,p.name from profiles p join accounts a on a.id=p.account_id
      where p.id=$1 and p.role<>'admin' and a.legacy_owner is null and (not a.suspended or a.staff_suspended) for update of a`,
          [q.id]
        )
      )
      need(
        suspend ? !target.suspended : target.staff_suspended,
        409,
        'Account state has changed. Refresh the list.'
      )
      await q.rows('update accounts set suspended=$2,staff_suspended=$2 where id=$1', [
        target.id,
        suspend,
      ])
      if (suspend)
        await q.rows(
          'update sessions set revoked_at=now() where profile_id=$1 and revoked_at is null',
          [q.id]
        )
      await record(q, 'member.' + q.b.action, target.name)
    }
  )
}
