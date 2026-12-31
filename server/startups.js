import { brandingRoutes, withLogo, draftLogo, saveLogo, logoVersion } from './branding.js'
import { z } from 'zod'
import { approved, need, found, text, opt, id, choices, audit, notify, serialize } from './core.js'
import { project, listing, limit, visible, viewer, pagination } from './access.js'
export const stages = [
  'Idea',
  'Research and Validation',
  'Prototype',
  'MVP Development',
  'Market Launch',
  'Growth',
]
const fields = {
  name: text(90),
  category: text(70),
  city: text(80),
  summary: text(900),
  solution: text(2400),
  problem: opt(1200),
  stage: z.enum(stages),
  visibility: z.enum(['public', 'private', 'invite']),
  audience: z.array(choices).min(1).max(3),
  showcase: z.boolean(),
  funding: z.boolean(),
  goal: z.number().int().min(0).max(1e12),
  reason: opt(300),
}
// Recheck the curator's public discovery rights independently of each viewer's rights.
const canFeature = `not s.is_company and s.visibility='public' and not s.archived and curator.role in ('mentor','investor')
 and curator.account_id<>d.account_id and curator.role=any(s.audience)
 and (curator.role<>'investor' or s.funding and d.approved)`
const team = `exists(select from memberships m where m.profile_id=$1 and m.startup_id=s.id and ended_at is null)`
export async function endSharing(q, sid, all = false) {
  await q.rows(
    `update grants set revoked_at=now() where revoked_at is null and document_id in(select id from documents where startup_id=$1)`,
    [sid]
  )
  await q.rows(
    `update connections set status='closed',updated_at=now() where startup_id=$1 and (kind in ('investment','access') or $2) and status in ('accepted','pending','shortlisted')`,
    [sid, all]
  )
}
async function save(q) {
  const { b, uid } = q
  if (b.funding)
    need(
      approved(q.me) && b.goal > 0 && b.audience.includes('investor') && b.visibility !== 'invite',
      403,
      'Fundraising needs founder approval, an NPR goal and an investor audience.'
    )
  need(
    !b.showcase || b.visibility === 'public',
    400,
    'Only a public listing can appear on the homepage.'
  )
  found(await q.one('select name from categories where name=$1', [b.category]))
  const args = [
    uid,
    b.name,
    b.category,
    b.city,
    b.summary,
    b.solution,
    b.stage,
    b.visibility,
    b.audience,
    b.showcase,
    b.funding,
    b.goal,
  ]
  let s, prev
  if (q.id) {
    prev = found(
      await q.one(
        'select * from startups where owner_id=$1 and id=$2 and not is_company for update',
        [uid, q.id]
      )
    )
    need(!prev.archived, 409, 'Restore before editing.')
    const change =
      prev.visibility !== b.visibility || prev.audience.some((a) => !b.audience.includes(a))
    if (
      change ||
      (prev.funding && !b.funding) ||
      prev.solution !== b.solution ||
      (q.req.body.problem !== undefined && prev.problem !== b.problem)
    )
      await endSharing(q, q.id, change)
    s = await q.one(
      `update startups set name=$2,category=$3,city=$4,summary=$5,solution=$6,stage=$7,visibility=$8,audience=$9,showcase=$10,funding=$11,goal=$12 where owner_id=$1 and id=$13 returning id`,
      [...args, q.id]
    )
  } else {
    await limit(q, 'startup')
    s = await q.one(
      `insert into startups(owner_id,name,category,city,summary,solution,stage,visibility,audience,showcase,funding,goal) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      args
    )
  }
  if (!prev || q.req.body.problem !== undefined)
    await q.rows('update startups set problem=$1 where id=$2', [b.problem, s.id])
  if (
    prev &&
    (b.visibility !== 'public' ||
      prev.audience.some((a) => !b.audience.includes(a)) ||
      (prev.funding && !b.funding))
  )
    await q.rows(
      `delete from profile_features f where startup_id=$1 and not exists(
      select from startups s join directory d on d.id=s.owner_id join directory curator on curator.id=f.profile_id
      where s.id=$1 and ${canFeature})`,
      [q.id]
    )
  if (!prev || prev.stage !== b.stage)
    await q.rows('insert into journey(startup_id,stage,reason) values($1,$2,$3)', [
      s.id,
      b.stage,
      b.reason || (!prev ? 'Startup created' : 'Stage changed'),
    ])
  let draft
  if (!prev && b.draftVersion) {
    draft = await q.one(
      'delete from startup_drafts where owner_id=$1 and version=$2 returning logo',
      [uid, b.draftVersion]
    )
    need(draft, 409, 'This draft changed in another tab. Reload to continue.')
  }
  await saveLogo(q, s.id, draft?.logo)
  await audit(q, uid, prev ? 'startup.edit' : 'startup.create', s.id)
  return s
}
export function startupRoutes(r) {
  brandingRoutes(r)
  r('post', '/me/featured', 'member', { startup: id, on: z.boolean() }, async (q) => {
    need(['mentor', 'investor'].includes(q.me.role))
    const args = [q.uid, q.b.startup]
    if (!q.b.on) {
      await q.rows('delete from profile_features where profile_id=$1 and startup_id=$2', args)
      return
    }
    await serialize(q, q.me.account_id)
    found(
      await q.one(
        `select s.id from startups s join directory d on d.id=s.owner_id
      join directory curator on curator.id=$1 where s.id=$2 and ${canFeature} for share of s`,
        args
      )
    )
    // A withdrawn, archived or newly ineligible pick must not take up a slot.
    await q.rows(
      `delete from profile_features f where f.profile_id=$1 and not exists(
      select from startups s join directory d on d.id=s.owner_id join directory curator on curator.id=$1
      where s.id=f.startup_id and ${canFeature})`,
      [q.uid]
    )
    const { count } = await q.one(
      'select count(*)::int count from profile_features where profile_id=$1 and startup_id<>$2',
      args
    )
    need(count < 3, 409, 'Remove a featured startup before adding another.')
    await q.rows(
      'insert into profile_features(profile_id,startup_id) values ($1,$2) on conflict do nothing',
      args
    )
  })
  r('get', '/showcase', 'public', null, (q) =>
    q.rows(
      `select s.id,s.name,s.category,s.city,s.stage,s.summary,${logoVersion} from startups s join directory d on d.id=s.owner_id where s.showcase and not s.archived and s.visibility='public' order by s.id desc limit 6`
    )
  )
  r('get', '/startups', 'member', null, (q) =>
    q.rows(
      `select s.id,s.owner_id,s.name,s.category,s.summary,s.city,s.stage,s.visibility,s.archived,s.funding,s.goal,s.created_at,d.name founder,${team} teammate,
 ${logoVersion},(select count(*)::int from openings o where o.open and o.startup_id=s.id) open_count,
 (select json_agg(r) from (select o.id,o.title,o.pay,o.kind,o.location from openings o
 where o.open and o.startup_id=s.id order by o.id desc limit 3) r) role_preview,
 case when s.owner_id=$1 or ${team} then pr.percent end percent from startups s join directory d on d.id=s.owner_id join progress pr on pr.startup_id=s.id where not s.is_company and ${visible}
 and (not s.archived or s.owner_id=$1) and ($4=0 or d.id=$4) and ($5='' or s.category=$5) and (concat_ws(' ',s.name,s.summary,s.city,s.stage) ilike '%'||$6||'%'
 or exists(select from openings o where o.startup_id=s.id and o.open and concat_ws(' ',o.title,o.description) ilike '%'||$6||'%'))
 and (not $13 or (s.owner_id<>$1 and not ${team} and not s.archived and s.visibility<>'invite' and
 'general'=any(s.audience) and exists(select from openings o where o.startup_id=s.id and o.open)))
 and (not $7 or s.owner_id=$1 or ${team})
 and (not $12 or exists(select from bookmarks b where b.kind='startup' and b.profile_id=$1 and b.target=s.id))
 and ($10=0 or exists(select from profile_features f join directory curator on curator.id=f.profile_id
    where f.profile_id=$10 and f.startup_id=s.id and ${canFeature}))
 and (not $11 or exists(select from directory curator where curator.id=$1 and ${canFeature}))
 order by s.id desc limit $8 offset $9`,
      [
        ...viewer(q),
        q.req.query.owner ? id.parse(q.req.query.owner) : 0,
        String(q.req.query.category || ''),
        String(q.req.query.q || '').slice(0, 90),
        q.req.query.mine === 'yes',
        ...pagination(q),
        q.req.query.featuredBy ? id.parse(q.req.query.featuredBy) : 0,
        q.req.query.pickable === 'yes',
        q.req.query.watch === 'yes',
        q.req.query.hiring === 'yes',
      ]
    )
  )
  r('get', '/startups/:id', 'member', null, async (q) => {
    const s = await project(q, q.id)
    const owner = found(
      await q.one(
        'select id,name,exists(select from profiles p where p.id=$1 and p.avatar_key is not null) has_avatar from directory where id=$1',
        [s.owner_id]
      )
    )
    if (!s.solution)
      s.access_pending = !!(await q.one(
        "select id from connections where startup_id=$1 and sender_id=$2 and kind='access' and status='pending'",
        [s.id, q.uid]
      ))
    const openings = await q.rows(
      'select * from openings where startup_id=$1 and (open or $2) order by id desc',
      [s.id, q.uid === s.owner_id]
    )
    if (s.owner_id !== q.uid) {
      delete s.audience
      delete s.showcase
    }
    return { ...s, owner, openings }
  })
  const draft = z.strictObject({
    ...fields,
    name: opt(90),
    category: opt(70),
    city: opt(80),
    summary: opt(900),
    solution: opt(2400),
    audience: z.array(choices).max(3),
  })
  r(
    'get',
    '/my-draft',
    'general',
    null,
    async (q) =>
      (await q.one(
        'select draft,version,logo is not null has_logo from startup_drafts where owner_id=$1',
        [q.uid]
      )) || {
        version: 0,
      }
  )
  r(
    'post',
    '/my-draft',
    'general',
    { draft, version: z.number().int().nonnegative(), removeLogo: z.boolean().optional() },
    async (q) => {
      const { draft, version } = q.b
      const logo = await draftLogo(q)
      const result = version
        ? await q.one(
            'update startup_drafts set draft=$1, logo=case when $4 then null else coalesce($5,logo) end, version=default where owner_id=$2 and version=$3 returning version',
            [draft, q.uid, version, !!q.b.removeLogo, logo]
          )
        : await q.one(
            'insert into startup_drafts(draft,owner_id,logo) values ($1,$2,$3) on conflict do nothing returning version',
            [draft, q.uid, logo]
          )
      need(result, 409, 'Your draft changed in another tab. Reload before saving.')
      return result
    },
    [withLogo]
  )
  r('delete', '/my-draft', 'general', { version: id }, async (q) => {
    const deleted = await q.one(
      'delete from startup_drafts where owner_id=$1 and version=$2 returning owner_id',
      [q.uid, q.b.version]
    )
    need(deleted, 409, 'Your draft changed in another tab. Reload before discarding.')
    return deleted
  })
  r(
    'post',
    '/startups',
    'general',
    {
      ...fields,
      removeLogo: z.boolean().optional(),
      draftVersion: z.number().int().nonnegative().optional(),
    },
    save,
    [withLogo]
  )
  r('patch', '/startups/:id', 'general', { ...fields, removeLogo: z.boolean().optional() }, save, [
    withLogo,
  ])
  r('post', '/startups/:id/archive', 'general', { archived: z.boolean() }, async (q) => {
    if (!q.b.archived) await limit(q, 'startup')
    found(
      await q.one(
        'update startups set archived=$1,showcase=false,funding=false where id=$2 and owner_id=$3 and not is_company and removed_at is null returning id',
        [q.b.archived, q.id, q.uid]
      )
    )
    await endSharing(q, q.id, true)
    if (q.b.archived) await q.rows('delete from profile_features where startup_id=$1', [q.id])
    await audit(q, q.uid, 'archive:' + q.b.archived, q.id)
  })
  // Specialists may browse openings only on ventures already visible to them. Writes stay general-only.
  r('get', '/openings', 'member', null, (q) =>
    q.rows(
      `select o.*,s.name,s.category,s.city,s.stage,s.is_company,
 exists(select from connections c where c.opening_id=o.id and c.sender_id=$1 and c.status in ('pending','shortlisted','accepted')) as applied,${logoVersion} from openings o join startups s on s.id=o.startup_id
 where ${visible} and s.visibility<>'invite' and not s.archived and o.open and s.owner_id<>$1 and 'general'=any(s.audience) and not ${team}
 and ($4='' or ($4='mine' and s.category=any($5::text[])) or s.category=$4)
 and ($6='' or o.kind=$6) and ($7='' or o.pay=$7) and concat_ws(' ',s.name,s.city,o.title,o.description) ilike '%'||$8||'%'
 and ($11=0 or o.id=$11)
 and ($12='all' or ($12='paid' and o.pay in ('Paid','Pay + equity')) or ($12='startup' and not s.is_company)) order by o.id desc limit $9 offset $10`,
      [
        ...viewer(q),
        String(q.req.query.interest || ''),
        String(q.me.interests) === '' ? [] : q.me.interests,
        String(q.req.query.kind || ''),
        String(q.req.query.pay || ''),
        String(q.req.query.q || '').slice(0, 90),
        ...pagination(q),
        q.req.query.one ? id.parse(q.req.query.one) : 0,
        z.enum(['all', 'paid', 'startup']).default('all').parse(q.req.query.show),
      ]
    )
  )
  r(
    'post',
    '/startups/:id/openings',
    'general',
    {
      title: text(100),
      kind: z.enum(['Co-founder', 'Team member', 'Employee', 'Project contributor']),
      pay: z.enum(['Paid', 'Equity only', 'Pay + equity']),
      terms: text(300),
      description: text(1200),
      hours: z.number().int().min(1).max(80),
      location: text(100),
    },
    async (q) => {
      const s = await project(q, q.id, 'owner'),
        b = q.b
      need(
        !s.archived && s.visibility !== 'invite' && s.audience.includes('general'),
        409,
        'Choose a listed startup open to general users.'
      )
      return q.one(
        'insert into openings(startup_id,title,kind,pay,terms,description,hours,location) values($1,$2,$3,$4,$5,$6,$7,$8) returning id',
        [s.id, b.title, b.kind, b.pay, b.terms, b.description, b.hours, b.location]
      )
    }
  )
  r('patch', '/openings/:id', 'general', { open: z.boolean() }, async (q) => {
    const o = found(await q.one('select * from openings where id=$1 for update', [q.id]))
    const employer = await listing(q, o.startup_id, 'owner')
    need(!employer.archived, 409, 'Restore this listing before changing its openings.')
    await q.rows('update openings set open=$1 where id=$2', [q.b.open, q.id])
    if (!q.b.open)
      await q.rows(
        "update connections set status='closed' where opening_id=$1 and status in ('pending','shortlisted')",
        [o.id]
      )
  })
  r('delete', '/startups/:id/team/:pid', 'general', null, async (q) => {
    const s = await project(q, q.id, 'owner')
    found(
      await q.one(
        'update memberships set ended_at=now() where startup_id=$1 and profile_id=$2 and ended_at is null returning title',
        [s.id, q.pid]
      )
    )
    await q.rows(
      "update connections set status='closed' where startup_id=$1 and $2 in (sender_id,recipient_id) and status='accepted'",
      [s.id, q.pid]
    )
    await q.rows('update work set assignee=null where startup_id=$1 and assignee=$2', [s.id, q.pid])
    await notify(q, q.pid, 'Team access ended at ' + s.name, '/requests')
  })
}
