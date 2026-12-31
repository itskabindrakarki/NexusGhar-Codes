import { z } from 'zod'
import { need, found, id, text, opt, date, notify, audit, approved } from './core.js'
import { project, live } from './access.js'
import { upload, openImage, storeImage } from './storage.js'
const task = {
  title: text(160),
  body: opt(2000),
  due: date.nullable().default(null),
  assignee: id.nullable().default(null),
}
async function checkMember(q, s, assignee) {
  if (assignee && assignee !== s.owner_id)
    need(
      await q.one(
        'select 1 from memberships where profile_id=$1 and startup_id=$2 and ended_at is null',
        [assignee, s.id]
      ),
      400,
      'Choose a current teammate.'
    )
}
export function workspaceRoutes(r) {
  // The personal workspace only contains tasks assigned to the signed-in
  // profile. Recheck membership on every load, even for a former assignee.
  r('get', '/my-work', 'general', null, async (q) => ({
    teams: await q.rows(
      `select s.id,s.name,s.category,s.stage,s.visibility,s.owner_id,('general'=any(s.audience) and s.visibility<>'invite') as can_post,(select version from startup_logos where startup_id=s.id) logo_version,
      case when s.owner_id=$1 then 'Founder' else m.title end as position,
      (select count(*)::int from openings o where o.open and o.startup_id=s.id) open_count,
      case when s.owner_id=$1 then (select count(distinct c.sender_id)::int from connections c
        where c.startup_id=s.id and c.kind='application' and c.status in ('pending','shortlisted')) end applicants
      from startups s left join memberships m on m.startup_id=s.id and m.profile_id=$1 and m.ended_at is null
      where not s.is_company and not s.archived and (s.owner_id=$1 or m.profile_id is not null)
      order by (s.owner_id=$1) desc,s.id desc`,
      [q.uid]
    ),
    tasks: await q.rows(
      `select w.*,s.name,s.owner_id,s.category,(select version from startup_logos where startup_id=s.id) logo_version from work w join startups s on s.id=w.startup_id
      join active_profiles p on p.id=w.creator
      where w.assignee=$1 and w.kind='task' and w.state in ('open','in_progress','done')
      and not s.archived and (s.owner_id=$1 or exists(select 1 from memberships m where
        m.startup_id=s.id and m.profile_id=$1 and m.ended_at is null)) order by w.due nulls last, w.id desc`,
      [q.uid]
    ),
  }))
  r('get', '/startups/:id/workspace', 'general', null, async (q) => {
    const s = await project(q, q.id, 'team')
    const team = await q.rows(
      `select d.id,d.name,coalesce(m.title,'Founder') title from directory d left join memberships m on d.id=m.profile_id and m.startup_id=$1 and m.ended_at is null where d.id=$2 or m.profile_id is not null order by d.name`,
      [s.id, s.owner_id]
    )
    const items = await q.rows(
      `select w.*,p.name creator_name from work w join active_profiles p on p.id=w.creator where w.startup_id=$1 and (w.state<>'proposed' and w.kind<>'feedback' or $2) order by w.id desc`,
      [s.id, s.owner_id === q.uid]
    )
    const progress = await q.one('select * from progress where startup_id=$1', [s.id])
    const history = await q.rows('select * from journey where startup_id=$1 order by id desc', [
      s.id,
    ])
    const documents =
      s.owner_id === q.uid
        ? await q.rows(
            'select id,name,created_at from documents where startup_id=$1 order by id desc',
            [s.id]
          )
        : []
    const grants =
      s.owner_id === q.uid
        ? await q.rows(
            `select g.*,d.name,p.name recipient from grants g join documents d on d.id=g.document_id join active_profiles p on p.id=g.recipient_id where d.startup_id=$1 order by g.id desc`,
            [s.id]
          )
        : []
    return { s, team, items, progress, history, documents, grants }
  })
  r(
    'post',
    '/startups/:id/work',
    'general',
    {
      ...task,
      kind: z.enum(['task', 'milestone', 'validation', 'update', 'resource']),
      state: z.enum(['open', 'in_progress', 'done']).default('open'),
    },
    async (q) => {
      const s = await project(q, q.id, 'team'),
        b = q.b
      need(s.owner_id === q.uid || b.kind !== 'milestone')
      need(
        b.state === 'open' || (b.kind === 'task' && (s.owner_id === q.uid || b.assignee === q.uid))
      )
      await checkMember(q, s, b.assignee)
      if (b.kind === 'validation') need(b.body && b.due, 400, 'Add a date and findings.')
      if (b.assignee && b.assignee !== q.uid)
        await notify(q, b.assignee, 'New assignment at ' + s.name, '/workspace/' + s.id)
      return q.one(
        'insert into work(startup_id,creator,kind,title,body,due,assignee,state) values($1,$2,$3,$4,$5,$6,$7,$8) returning id',
        [s.id, q.uid, b.kind, b.title, b.body, b.due, b.assignee, b.state]
      )
    }
  )
  r(
    'post',
    '/connections/:id/proposal',
    'mentor',
    { title: text(160), body: text(1500), kind: z.enum(['task', 'milestone', 'feedback']) },
    async (q) => {
      const c = await live(q, q.id, ['mentoring'])
      await notify(
        q,
        c.owner_id,
        q.me.name +
          (q.b.kind === 'feedback' ? ' shared feedback on ' : ' proposed a ' + q.b.kind + ' for ') +
          c.name,
        '/workspace/' + c.startup_id
      )
      return q.one(
        `insert into work(startup_id,creator,kind,title,body,state,proposed_in) values($1,$2,$3,$4,$5,$6,$7) returning id`,
        [
          c.startup_id,
          q.uid,
          q.b.kind,
          q.b.title,
          q.b.body,
          q.b.kind === 'feedback' ? 'open' : 'proposed',
          c.id,
        ]
      )
    }
  )
  r(
    'patch',
    '/work/:id',
    'general',
    {
      state: z.enum(['done', 'open', 'in_progress', 'archived']).optional(),
      title: text(160).optional(),
      body: z.string().trim().max(2000).optional(),
      due: date.nullable().optional(),
      assignee: id.nullable().optional(),
    },
    async (q) => {
      const w = found(await q.one('select * from work where id=$1 for update', [q.id]))
      const s = await project(q, w.startup_id, 'team'),
        own = s.owner_id === q.uid,
        b = q.b
      const taskChange =
        w.kind === 'task' &&
        ['open', 'in_progress', 'done'].includes(w.state) &&
        ['open', 'in_progress', 'done'].includes(b.state)
      need(
        own ||
          (w.assignee === q.uid &&
            Object.keys(b).length === 1 &&
            (taskChange || (w.kind === 'milestone' && w.state === 'open' && b.state === 'done')))
      )
      if (b.state === 'in_progress') need(taskChange)
      if (w.state === 'proposed') need(own && ['open', 'archived'].includes(b.state))
      if (w.state === 'proposed' && b.state === 'open') await live(q, w.proposed_in, ['mentoring'])
      if (b.assignee) await checkMember(q, s, b.assignee)
      const updated = { ...w, ...b }
      await q.rows('update work set state=$2,title=$3,body=$4,due=$5,assignee=$6 where id=$1', [
        w.id,
        updated.state,
        updated.title,
        updated.body,
        updated.due,
        updated.assignee,
      ])
      if (w.state === 'proposed')
        await notify(
          q,
          w.creator,
          b.state === 'open' ? 'Your proposal was accepted.' : 'Your proposal was declined.',
          '/requests?focus=' + w.proposed_in
        )
      if (b.assignee && b.assignee !== w.assignee)
        await notify(q, b.assignee, 'New assignment at ' + s.name, '/workspace/' + s.id)
    }
  )
  r(
    'post',
    '/startups/:id/files',
    'general',
    { name: text(100) },
    async (q) => {
      const s = await project(q, q.id, 'owner')
      need(!s.archived && approved(q.me))
      const key = await storeImage(q.req.file)
      return q.one(
        'insert into documents(startup_id,owner_id,name,file_key) values($1,$2,$3,$4) returning id',
        [s.id, q.uid, q.b.name, key]
      )
    },
    [upload]
  )
  r(
    'post',
    '/files/:id/grants',
    'general',
    { connection: id, purpose: text(240), days: z.number().int().min(1).max(90) },
    async (q) => {
      const f = found(
        await q.one('select * from documents where id=$1 and owner_id=$2', [q.id, q.uid])
      )
      const c = await live(q, q.b.connection, ['investment'])
      need(c.startup_id === f.startup_id && c.owner_id === q.uid)
      await audit(q, q.uid, 'share', f.id)
      await notify(q, c.other, 'A document was shared with you.', '/messages/' + c.id)
      return q.one(
        `insert into grants(document_id,connection_id,recipient_id,purpose,expires_at) values($1,$2,$3,$4,now()+$5*interval '1 day') returning id`,
        [q.id, c.id, c.other, q.b.purpose, q.b.days]
      )
    }
  )
  r('delete', '/grants/:id', 'general', null, async (q) => {
    found(
      await q.one(
        `update grants set revoked_at=now() where id=$1 and document_id in(select id from documents where owner_id=$2) returning id`,
        [q.id, q.uid]
      )
    )
    await audit(q, q.uid, 'revoke', q.id)
  })
  r('get', '/connections/:id/files', 'member', null, async (q) => {
    const c = await live(q, q.id, ['investment'])
    return q.rows(
      `select d.id,d.name,g.expires_at,g.purpose from grants g join documents d on g.document_id=d.id where g.connection_id=$1 and g.expires_at>now() and g.revoked_at is null and d.startup_id=$2`,
      [c.id, c.startup_id]
    )
  })
  r('get', '/files/:id', 'member', null, async (q) => {
    const f = found(
      await q.one(
        'select d.* from documents d join startups s on s.id=d.startup_id where d.id=$1 and s.removed_at is null',
        [q.id]
      )
    )
    if (f.owner_id !== q.uid) {
      const g = found(
        await q.one(
          'select * from grants where document_id=$1 and recipient_id=$2 and revoked_at is null and expires_at>now() order by id desc limit 1 for share',
          [f.id, q.uid]
        )
      )
      const c = await live(q, g.connection_id, ['investment'])
      need(c.startup_id === f.startup_id)
    }
    await audit(q, q.uid, 'download', q.id)
    return openImage(f.file_key)
  })
}
