import { z } from 'zod'
import { need, found, id, text, web, notify, audit, serialize } from './core.js'
import { listing, limit, noConflict, connection, live, pagination } from './access.js'
const pending = ['pending', 'shortlisted'],
  team = ['application', 'invitation']
async function makeRequest(q) {
  const { kind, target, opening, note, startup } = q.b
  const s = await listing(q, startup),
    owner = s.owner_id === q.uid,
    dest = owner ? target : s.owner_id
  need(!s.is_company || kind === 'application', 400, 'Company pages accept job applications only.')
  need(
    !s.archived && dest && dest !== q.uid,
    400,
    'Choose an eligible recipient and active startup.'
  )
  const other = found(await q.one('select * from directory where id=$1', [dest]))
  need(q.me.account_id !== other.account_id)
  if (team.includes(kind)) {
    need(
      q.me.role === 'general' &&
        other.role === 'general' &&
        owner === (kind === 'invitation') &&
        opening &&
        s.visibility !== 'invite' &&
        s.audience.includes('general')
    )
    found(
      await q.one('select id from openings where id=$1 and startup_id=$2 and open for share', [
        opening,
        s.id,
      ])
    )
    if (owner) need(other.available, 409, 'This member is unavailable.')
    await noConflict(q, s.id, owner ? other.account_id : q.me.account_id)
  } else {
    need(!opening, 400, 'Unexpected opening.')
    if (kind === 'access') need(!owner && !s.teammate && s.visibility !== 'public' && !s.granted)
    if (kind === 'mentoring') {
      need(owner && other.role === 'mentor' && other.available)
      await noConflict(q, s.id, other.account_id)
    }
    if (kind === 'investment') {
      need(
        s.funding &&
          s.audience.includes('investor') &&
          (owner ? other.role === 'investor' && other.available : q.me.role === 'investor')
      )
      found(await q.one('select id from directory where id=$1 and approved', [s.owner_id]))
      await noConflict(q, s.id, owner ? other.account_id : q.me.account_id)
    }
  }
  if (q.me.role === 'general' && kind !== 'access') await limit(q, kind)
  const row = await q.one(
    'insert into connections(startup_id,opening_id,sender_id,recipient_id,kind,note) values($1,$2,$3,$4,$5,$6) returning id',
    [s.id, opening, q.uid, dest, kind, note]
  )
  const action = {
    application: 'applied for a role at',
    invitation: 'invited you to join',
    access: 'requested access to the solution for',
    mentoring: 'requested your mentorship for',
    investment: 'wants to discuss funding for',
  }[kind]
  await notify(q, dest, `${q.me.name} ${action} ${s.name}`, '/requests?focus=' + row.id)
  return row
}
async function transition(q) {
  const c = await connection(q, q.id, true),
    state = q.b.status
  const incoming = q.uid === c.recipient_id,
    engaged = c.status === 'accepted'
  need(engaged || pending.includes(c.status), 409, 'Request already resolved.')
  if (engaged)
    need(
      state === 'closed' ||
        (state === 'completed' && c.kind === 'mentoring' && q.uid === c.owner_id)
    )
  else
    need(
      incoming
        ? ['accepted', 'declined'].includes(state) ||
            (state === 'shortlisted' && c.kind === 'application' && c.status === 'pending')
        : state === 'withdrawn'
    )
  if (state === 'accepted') {
    const s = await listing(q, c.startup_id)
    need(!s.archived)
    const users = await q.rows('select * from directory where id in($1,$2)', [q.uid, c.other])
    need(users.length === 2)
    const partner = users.find((u) => u.id !== c.owner_id)
    need(partner)
    if (c.kind !== 'access') await noConflict(q, s.id, partner.account_id)
    if (c.kind === 'investment') need(s.funding && users.every((u) => u.approved))
    if (s.is_company) {
      // A recruiter can speak to multiple candidates without filling the job,
      // changing anyone's membership or granting access to a workspace.
      need(c.kind === 'application')
      found(
        await q.one('select id from openings where id=$1 and startup_id=$2 and open for share', [
          c.opening_id,
          s.id,
        ])
      )
    } else if (team.includes(c.kind)) {
      const o = found(
        await q.one('select * from openings where id=$1 and startup_id=$2 and open for update', [
          c.opening_id,
          s.id,
        ])
      )
      await q.rows(
        `insert into memberships(startup_id,profile_id,title) values($1,$2,$3) on conflict(startup_id,profile_id) do update set ended_at=null,title=excluded.title,joined_at=now()`,
        [s.id, partner.id, o.title]
      )
      await q.rows('update openings set open=false where id=$1', [o.id])
      await q.rows(
        `update connections set status='closed' where startup_id=$1 and id<>$2 and status in ('pending','shortlisted','accepted') and
 (opening_id=$3 or exists(select from profiles p where p.id in (sender_id,recipient_id) and p.account_id=$4))`,
        [s.id, c.id, o.id, partner.account_id]
      )
    }
  }
  await q.rows('update connections set status=$1,updated_at=now() where id=$2', [state, q.id])
  if (engaged) {
    await q.rows(
      "update meetings set status='cancelled' where connection_id=$1 and status in ('confirmed','proposed')",
      [q.id]
    )
    await q.rows(
      'update grants set revoked_at=now() where connection_id=$1 and revoked_at is null',
      [q.id]
    )
  }
  const subject = {
    application: 'Role application',
    invitation: 'Team invitation',
    access: 'Access request',
    mentoring: 'Mentoring request',
    investment: 'Investor introduction',
  }[c.kind]
  const notice =
    c.is_company && state === 'accepted'
      ? c.name + ' invited you to chat about your application'
      : `${subject} ${state} · ${c.name}`
  await notify(q, c.other, notice, '/requests?focus=' + c.id)
  await audit(q, q.uid, 'connection.' + state, c.id)
}
export function teamRoutes(r) {
  r(
    'post',
    '/connections',
    'member',
    {
      kind: z.enum(['application', 'invitation', 'mentoring', 'investment', 'access']),
      startup: id,
      opening: id.optional(),
      target: id.optional(),
      note: text(1500),
    },
    makeRequest
  )
  r(
    'patch',
    '/connections/:id',
    'member',
    { status: z.enum(['shortlisted', 'accepted', 'declined', 'withdrawn', 'closed', 'completed']) },
    transition
  )
  r('get', '/requests', 'member', null, async (q) => {
    const query = q.req.query
    const args = [
      q.uid,
      query.startup ? id.parse(query.startup) : 0,
      z
        .enum(['', 'invitation', 'application', 'mentoring', 'investment', 'access'])
        .parse(query.type || ''),
      z.enum(['', 'Sent', 'Received']).parse(query.dir || ''),
    ]
    // Compute tab counts independently of the visible page. Use the same
    // audience and direction for both the count and the actual request list.
    const available = `with queue as (
      select c.*,s.name,s.is_company,s.owner_id,o.title,o.pay,p.name other_name,p.id other_id,p.role other_role,p.avatar_key is not null other_photo,
      case when c.status in ('pending','shortlisted') then case when c.recipient_id=$1 then 'review' else 'sent' end
        when c.status='accepted' then 'active' else 'history' end as bucket
      from connections c join startups s on s.id=c.startup_id join active_profiles p on p.id=case when c.sender_id=$1 then c.recipient_id else c.sender_id end
      left join openings o on o.id=c.opening_id
      where $1 in(c.sender_id,c.recipient_id) and s.removed_at is null and ($2=0 or s.id=$2)
        and ($3='' or c.kind=$3) and ($4='' or ($4='Sent' and c.sender_id=$1) or ($4='Received' and c.recipient_id=$1)))`
    const counts = { review: 0, sent: 0, active: 0, history: 0 }
    // A request can move to another tab between delivery and opening the notification.
    // Locate it in the recipient's existing queue, preserving the same access checks.
    const focus = query.focus ? id.parse(query.focus) : 0
    let focusedTab
    for (const t of await q.rows(
      available +
        ' select bucket,count(*)::int n,bool_or(id=$5) as focused from queue group by bucket',
      [...args, focus]
    )) {
      counts[t.bucket] = t.n
      if (t.focused) focusedTab = t.bucket
    }
    const tab = query.tab
      ? z.enum(['review', 'sent', 'active', 'history']).parse(query.tab)
      : focusedTab || Object.keys(counts).find((k) => counts[k]) || 'review'
    const offset = Math.max(0, Math.min(100000, parseInt(query.offset) || 0))
    const items = await q.rows(
      available +
        ` select q.*,de.state deal,de.founder_npr,de.investor_npr,rev.stars
      from queue q left join deals de on de.connection_id=q.id left join reviews rev on rev.connection_id=q.id
      where q.bucket=$5 order by (q.id=$7) desc,q.updated_at desc,q.id desc limit 20 offset $6`,
      [...args, tab, offset, focus]
    )
    return { items, tab, counts, offset }
  })
  r('get', '/connections', 'member', null, (q) =>
    q.rows(
      `select c.*,s.name,s.is_company,s.owner_id,o.title,(select version from startup_logos where startup_id=s.id) logo_version,p.name other_name,p.id other_id,p.avatar_key is not null other_photo,de.state deal,de.founder_npr,de.investor_npr,
 (select count(*)::int from messages where connection_id=c.id and author_id<>$1 and read_at is null) unread,rev.stars
 from connections c join startups s on s.id=c.startup_id join active_profiles p on p.id=case when c.sender_id=$1 then c.recipient_id else c.sender_id end
 left join openings o on o.id=c.opening_id left join deals de on de.connection_id=c.id left join reviews rev on rev.connection_id=c.id
 where $1 in(c.sender_id,c.recipient_id) and s.removed_at is null order by c.updated_at desc,c.id desc limit $2 offset $3`,
      [q.uid, ...pagination(q)]
    )
  )
  r('get', '/connections/:id/messages', 'member', null, async (q) => {
    await live(q, q.id)
    return q.rows(
      `select * from messages where connection_id=$1 and id<$2 order by id desc limit 100`,
      [q.id, q.req.query.before ? id.parse(q.req.query.before) : 2147483647]
    )
  })
  r('post', '/connections/:id/read', 'member', { through: id.optional() }, async (q) => {
    await live(q, q.id)
    await q.rows(
      'update messages set read_at=now() where connection_id=$1 and author_id<>$2 and read_at is null and id<=$3',
      [q.id, q.uid, q.b.through || 2147483647]
    )
  })
  r('post', '/connections/:id/messages', 'member', { body: text(3500) }, async (q) => {
    const c = await live(q, q.id)
    const m = await q.one(
      'insert into messages(connection_id,author_id,body) values($1,$2,$3) returning id',
      [q.id, q.uid, q.b.body]
    )
    await q.rows('update connections set updated_at=now() where id=$1', [q.id])
    await notify(q, c.other, 'Message from ' + q.me.name, '/messages/' + c.id)
    return m
  })
  r('get', '/meetings', 'member', null, (q) =>
    q.rows(
      `select m.*,s.name,p.name counterpart from meetings m join connections c on c.id=m.connection_id join startups s on s.id=c.startup_id
 join directory p on p.id=case when sender_id=$1 then recipient_id else sender_id end where $1 in (sender_id,recipient_id) and c.status='accepted' and not s.archived order by starts_at`,
      [q.uid]
    )
  )
  r(
    'post',
    '/connections/:id/meetings',
    'member',
    { title: text(100), url: web, starts_at: z.iso.datetime() },
    async (q) => {
      const c = await live(q, q.id)
      need(Date.parse(q.b.starts_at) > Date.now(), 400, 'Choose a future time.')
      await q.rows(
        'insert into meetings(connection_id,creator,title,url,starts_at) values($1,$2,$3,$4,$5)',
        [c.id, q.uid, q.b.title, q.b.url, q.b.starts_at]
      )
      await notify(q, c.other, 'Meeting proposed for ' + c.name, '/schedule')
    }
  )
  r(
    'patch',
    '/meetings/:id',
    'member',
    { status: z.enum(['confirmed', 'cancelled', 'completed']) },
    async (q) => {
      const m = found(await q.one('select * from meetings where id=$1 for update', [q.id]))
      const c = await live(q, m.connection_id),
        state = q.b.status
      need(['confirmed', 'proposed'].includes(m.status), 409, 'Meeting already ended.')
      if (state === 'confirmed') {
        need(m.status === 'proposed' && m.creator !== q.uid && m.starts_at > new Date())
        for (const p of [c.sender_id, c.recipient_id].sort((a, b) => a - b)) await serialize(q, p)
        const clash = await q.one(
          `select m.id from meetings m join connections c on c.id=m.connection_id where c.status='accepted' and m.status='confirmed'
 and (sender_id in ($1,$2) or recipient_id in ($1,$2)) and abs(extract(epoch from (starts_at-$3::timestamptz)))<1800`,
          [c.sender_id, c.recipient_id, m.starts_at]
        )
        need(!clash, 409, 'One participant already has a meeting at that time.')
      }
      if (state === 'completed') need(m.status === 'confirmed' && m.starts_at <= new Date())
      await q.rows('update meetings set status=$2 where id=$1', [m.id, state])
      await notify(q, c.other, 'Meeting ' + state, '/schedule')
    }
  )
  r(
    'post',
    '/connections/:id/review',
    'general',
    { stars: z.number().int().min(1).max(5), note: text(800) },
    async (q) => {
      const c = await connection(q, q.id)
      need(c.status === 'completed' && c.kind === 'mentoring' && q.uid === c.owner_id)
      await q.rows(
        `insert into reviews(connection_id,author_id,mentor_id,stars,note) values($1,$2,$3,$4,$5)
 on conflict(connection_id) do update set stars=excluded.stars,note=excluded.note,created_at=now()`,
        [q.id, q.uid, c.other, q.b.stars, q.b.note]
      )
    }
  )
  r(
    'post',
    '/connections/:id/deal',
    'member',
    { amount: z.number().int().positive().max(1e12) },
    async (q) => {
      const c = await live(q, q.id, ['investment'])
      await q.one('select id from connections where id=$1 for update', [c.id])
      const old = await q.one('select * from deals where connection_id=$1 for update', [c.id])
      need(
        !['confirmed', 'under_review'].includes(old?.state),
        409,
        'Already submitted for review.'
      )
      const a = c.owner_id === q.uid ? q.b.amount : +old?.founder_npr || null,
        b = c.owner_id !== q.uid ? q.b.amount : +old?.investor_npr || null
      const state = !a || !b ? 'reported' : a === b ? 'under_review' : 'mismatch'
      await q.rows(
        `insert into deals(connection_id,founder_npr,investor_npr,state) values($1,$2,$3,$4)
 on conflict(connection_id) do update set founder_npr=$2,investor_npr=$3,state=$4,reviewed_by=null,updated_at=now()`,
        [q.id, a, b, state]
      )
      await notify(
        q,
        c.other,
        'Funding outcome ' + state.replaceAll('_', ' ') + ' · ' + c.name,
        '/requests?focus=' + c.id
      )
      await audit(q, q.uid, 'funding.report', q.id)
      return { state }
    }
  )
}
