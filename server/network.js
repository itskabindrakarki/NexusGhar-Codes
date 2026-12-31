import { z } from 'zod'
import { profileDetails } from './profile-details.js'
import { need, id, text, opt, web, found, notify, approved } from './core.js'
import { project, listing, pagination } from './access.js'
import { upload, storeImage, openImage } from './storage.js'
const tags = z.array(text(65)).max(30)
const examples = z
  .array(
    z.strictObject({
      title: text(120),
      org: text(120),
      year: z.number().int().min(1900).max(new Date().getFullYear()),
      url: web,
      description: opt(600),
    })
  )
  .max(40)
const publicFields =
  'd.id,d.role,d.name,d.heading,d.city,d.bio,d.skills,d.interests,d.hours,d.available,d.focus,d.achievements,d.certificates,d.approved,exists(select from profiles photo where photo.id=d.id and photo.avatar_key is not null) has_avatar'
const postFilter = `not p.hidden and exists(select from directory where id=p.author_id) and
 (p.startup_id is null or exists(select from startups s join directory owner on owner.id=s.owner_id where s.id=p.startup_id and not s.archived and s.visibility='public' and (($1=any(s.audience) and ($1<>'investor' or s.funding and owner.approved)) or s.owner_id=$2)))`
async function post(q, pid) {
  return found(
    await q.one(`select p.* from posts p where ${postFilter} and p.id=$3`, [q.me.role, q.uid, pid])
  )
}
export function networkRoutes(r) {
  r(
    'post',
    '/me/photo',
    'account',
    {},
    async (q) => {
      need(q.me.role !== 'admin')
      const image = await storeImage(q.req.file, 480)
      await q.rows('update profiles set avatar_key=$2 where id=$1', [q.uid, image])
    },
    [upload]
  )
  r('delete', '/me/photo', 'account', null, (q) =>
    q.rows('update profiles set avatar_key=null where id=$1', [q.uid])
  )
  r('get', '/people/:id/photo', 'account', null, async (q) => {
    if (q.uid === q.id) return openImage(q.me.avatar_key)
    need(q.me.role === 'general' || (q.me.role !== 'admin' && approved(q.me)))
    const person = found(
      await q.one(
        'select p.avatar_key from profiles p join directory d on p.id=d.id where p.id=$1',
        [q.id]
      )
    )
    return openImage(person.avatar_key)
  })
  r(
    'patch',
    '/me',
    'account',
    {
      name: text(90),
      heading: opt(120),
      bio: opt(1200),
      city: opt(100),
      skills: tags,
      interests: tags,
      hours: z.number().int().min(0).max(100),
      available: z.boolean(),
      focus: opt(240),
      achievements: examples,
      certificates: examples,
      details: profileDetails.optional(),
    },
    async ({ one, uid, b, me }) => {
      need(!b.details || b.details.role === me.role, 400, 'Select the details for the active role.')
      await one(
        `update profiles set name=$2,heading=$3,bio=$4,city=$5,skills=$6,interests=$7,hours=$8,available=$9,focus=$10,achievements=$11,certificates=$12,details=coalesce($13::jsonb,details) where id=$1`,
        [
          uid,
          b.name,
          b.heading,
          b.bio,
          b.city,
          b.skills,
          b.interests,
          b.hours,
          b.available,
          b.focus,
          JSON.stringify(b.achievements),
          JSON.stringify(b.certificates),
          b.details ? JSON.stringify(b.details) : null,
        ]
      )
    }
  )
  r('get', '/people', 'member', null, (q) =>
    q.rows(
      `select ${publicFields},(select round(avg(stars),1) from mentor_feedback r join directory ap on ap.id=r.author_id where mentor_id=d.id) rating,(select count(*)::int from mentor_feedback r join directory ap on ap.id=r.author_id where mentor_id=d.id) review_count from directory d where d.account_id<>$1 and ($2='' or d.role=$2) and
 concat_ws(' ',name,heading,city,array_to_string(skills,' '),focus) ilike '%'||$3||'%' and ($4='' or $4=any(interests) or ($4='mine' and interests && $7::text[])) order by approved desc,name,id limit $5 offset $6`,
      [
        q.me.account_id,
        String(q.req.query.role || ''),
        String(q.req.query.q || '').slice(0, 90),
        String(q.req.query.interest || ''),
        ...pagination(q),
        q.me.interests,
      ]
    )
  )
  r('get', '/people/:id', 'member', null, async (q) => {
    const person = found(
      await q.one(
        `select ${publicFields},p.details,
        exists(select from follows where target=d.id and profile_id=$1) following,
        (select count(*)::int from follows f join directory a on a.id=f.profile_id where f.target=d.id) followers,
        (select count(*)::int from follows f join directory a on a.id=f.target where f.profile_id=d.id) following_count,
        (select round(avg(r.stars),1) from mentor_feedback r join directory a on a.id=r.author_id where r.mentor_id=d.id) rating,
        (select count(*)::int from mentor_feedback r join directory a on a.id=r.author_id where r.mentor_id=d.id) review_count
        from directory d join profiles p on p.id=d.id where d.id=$2`,
        [q.uid, q.id]
      )
    )
    const my_rating =
      person.role === 'mentor'
        ? await q.one(
            'select stars,note,mentored from mentor_feedback where mentor_id=$1 and author_id=$2',
            [q.id, q.uid]
          )
        : null
    const reviews = await q.rows(
      'select r.stars,r.note,d.name,d.id,r.mentored from mentor_feedback r join directory d on d.id=r.author_id where mentor_id=$1 order by r.created_at desc limit 20',
      [q.id]
    )
    return { ...person, reviews, my_rating }
  })
  r('get', '/people/:id/network', 'member', null, async (q) => {
    found(await q.one('select id from directory where id=$1', [q.id]))
    const incoming = z.enum(['followers', 'following']).parse(q.req.query.list) === 'followers'
    return q.rows(
      `select d.id,d.name,d.role,d.heading,d.approved,p.avatar_key is not null as has_avatar
      from follows f join directory d on d.id=f.${incoming ? 'profile_id' : 'target'}
      join profiles p on p.id=d.id where f.${incoming ? 'target' : 'profile_id'}=$1 order by lower(d.name),d.id limit $2 offset $3`,
      [q.id, ...pagination(q)]
    )
  })
  r(
    'put',
    '/people/:id/rating',
    'member',
    { stars: z.number().int().min(1).max(5), note: opt(800) },
    async (q) => {
      const mentor = await q.one(
        "select id from directory where id=$1 and role='mentor' and account_id<>$2",
        [q.id, q.me.account_id]
      )
      need(mentor, 403, 'Choose another active mentor.')
      const session = await q.one(
        "select id from connections where sender_id=$1 and recipient_id=$2 and kind='mentoring' and status='completed' order by updated_at desc,id desc limit 1",
        [q.uid, q.id]
      )
      const values = [q.id, q.uid, q.b.stars, q.b.note]
      if (session) {
        await q.rows(
          `insert into reviews(mentor_id,author_id,stars,note,connection_id) values($1,$2,$3,$4,$5)
      on conflict(connection_id) do update set stars=excluded.stars,note=excluded.note,created_at=now()`,
          [...values, session.id]
        )
      } else {
        await q.rows(
          `insert into peer_reviews(mentor_id,author_id,stars,note) values($1,$2,$3,$4)
      on conflict(mentor_id,author_id) do update set stars=excluded.stars,note=excluded.note,created_at=now()`,
          values
        )
      }
    }
  )
  r('post', '/people/:id/follow', 'member', { on: z.boolean() }, async (q) => {
    need(q.uid !== q.id)
    found(await q.one('select id from directory where id=$1', [q.id]))
    await q.rows(
      q.b.on
        ? 'insert into follows values ($1,$2) on conflict do nothing'
        : 'delete from follows where profile_id=$1 and target=$2',
      [q.uid, q.id]
    )
  })
  r(
    'post',
    '/visits',
    'member',
    { kind: z.enum(['profile', 'startup', 'company']), target: id },
    async (q) => {
      const { kind, target } = q.b
      let owner = target
      if (kind !== 'profile') {
        const s = await listing(q, target)
        need(s.is_company === (kind === 'company'), 404, 'Listing unavailable.')
        owner = s.owner_id
      }
      const p = found(await q.one('select account_id from directory where id=$1', [owner]))
      if (p.account_id !== q.me.account_id)
        await q.rows(
          'insert into visits(viewer,kind,target) values ($1,$2,$3) on conflict do nothing',
          [q.uid, kind, target]
        )
    }
  )
  r('get', '/views', 'member', null, (q) =>
    q.rows(
      `select kind,target,day,p.role,count(*)::int views from visits v join active_profiles p on p.id=v.viewer where
 ((kind='profile' and target=$1) or (kind in ('startup','company') and exists(select from startups s where s.id=v.target and s.owner_id=$1))) and day>=(now() at time zone 'Asia/Kathmandu')::date-29 group by kind,target,day,p.role order by day`,
      [q.uid]
    )
  )
  // Only send grouped traffic. The requester never receives visitor IDs.
  r('get', '/views/summary', 'member', null, async (q) => {
    const here = await q.one("select (now() at time zone 'Asia/Kathmandu')::date today")
    const rows = await q.rows(
      `select v.kind,v.target,v.day,
      case when p.role='general' and exists(select 1 from startups s where s.owner_id=v.viewer and not s.archived and not s.is_company)
      then 'founder' else p.role end as viewer_role, count(*)::int views
      from visits v join active_profiles p on p.id=v.viewer where
      ((v.kind='profile' and v.target=$1) or (v.kind in ('startup','company') and exists(select from startups s where s.id=v.target and s.owner_id=$1)))
      and v.day between $2::date-29 and $2::date group by 1,2,3,4 order by v.day desc`,
      [q.uid, here.today]
    )
    const visitors = await q.rows(
      `select v.kind,v.target,count(distinct v.viewer)::int as monthly,
      (count(distinct v.viewer) filter(where v.day>=$2::date-6))::int as weekly
      from visits v join active_profiles p on p.id=v.viewer where
      ((v.kind='profile' and v.target=$1) or (v.kind in ('startup','company') and exists(select from startups s where s.id=v.target and s.owner_id=$1)))
      and v.day between $2::date-29 and $2::date group by 1,2`,
      [q.uid, here.today]
    )
    return { ...here, rows, visitors }
  })
  r('get', '/posts', 'member', null, (q) =>
    q.rows(
      `select p.id,p.author_id,p.body,p.kind,p.created_at,p.startup_id,(select name from startups s where s.id=p.startup_id) startup_name,p.image_key is not null photo,d.name,d.heading,d.role,d.approved,exists(select from profiles av where av.id=d.id and av.avatar_key is not null) has_avatar,
 (select count(*)::int from reactions r join active_profiles ap on ap.id=r.profile_id where post_id=p.id) likes,exists(select from reactions where post_id=p.id and profile_id=$2) liked,
 (select count(*)::int from comments c join active_profiles ap on ap.id=c.author_id where post_id=p.id) comments
 from posts p join directory d on d.id=p.author_id where ${postFilter}
 and ($3=0 or p.id=$3) and ($4=0 or p.author_id=$4)
 and (not $5 or exists(select from follows where profile_id=$2 and target=p.author_id))
 and ($9=0 or p.startup_id=$9)
 and ($8<>'ideas' or p.kind='Idea') and ($8<>'photos' or p.image_key is not null)
 order by p.id desc limit $6 offset $7`,
      [
        q.me.role,
        q.uid,
        q.req.query.post ? id.parse(q.req.query.post) : 0,
        q.req.query.author ? id.parse(q.req.query.author) : 0,
        q.req.query.following === 'yes',
        ...pagination(q),
        z.enum(['ideas', 'photos', 'posts']).default('posts').parse(q.req.query.section),
        q.req.query.startup ? id.parse(q.req.query.startup) : 0,
      ]
    )
  )
  r(
    'post',
    '/posts',
    'member',
    {
      body: text(3000),
      kind: z.enum(['Update', 'Idea', 'Question', 'Milestone', 'Story']),
      startup_id: id.optional(),
    },
    async (q) => {
      if (q.b.startup_id) {
        const s = await project(q, q.b.startup_id, 'owner')
        need(!s.archived && s.visibility === 'public')
      }
      return q.one(
        'insert into posts(author_id,body,kind,startup_id,image_key) values ($1,$2,$3,$4,$5) returning id',
        [
          q.uid,
          q.b.body,
          q.b.kind,
          q.b.startup_id,
          q.req.file ? await storeImage(q.req.file) : null,
        ]
      )
    },
    [upload]
  )
  r('get', '/posts/:id/image', 'member', null, async (q) =>
    openImage((await post(q, q.id)).image_key)
  )
  r('delete', '/posts/:id', 'member', null, async (q) =>
    found(await q.one('delete from posts where author_id=$1 and id=$2 returning id', [q.uid, q.id]))
  )
  r('post', '/posts/:id/like', 'member', { on: z.boolean() }, async (q) => {
    await post(q, q.id)
    await q.rows(
      q.b.on
        ? 'insert into reactions values ($1,$2) on conflict do nothing'
        : 'delete from reactions where post_id=$1 and profile_id=$2',
      [q.id, q.uid]
    )
  })
  r('get', '/posts/:id/comments', 'member', null, async (q) => {
    await post(q, q.id)
    return q.rows(
      'select c.*,d.name from comments c join directory d on d.id=c.author_id where post_id=$1 order by c.id desc limit $2 offset $3',
      [q.id, ...pagination(q)]
    )
  })
  r('post', '/posts/:id/comments', 'member', { body: text(1000) }, async (q) => {
    const p = await post(q, q.id)
    await q.rows('insert into comments(author_id,post_id,body) values ($1,$2,$3)', [
      q.uid,
      q.id,
      q.b.body,
    ])
    if (q.uid !== p.author_id)
      await notify(q, p.author_id, 'New comment from ' + q.me.name, '/post/' + q.id)
  })
  r('delete', '/comments/:id', 'member', null, async (q) =>
    found(
      await q.one('delete from comments where author_id=$1 and id=$2 returning id', [q.uid, q.id])
    )
  )
  r('post', '/posts/:id/report', 'member', { reason: text(500) }, async (q) => {
    await post(q, q.id)
    await q.rows('insert into reports(reporter,post_id,reason) values($1,$2,$3)', [
      q.uid,
      q.id,
      q.b.reason,
    ])
  })
  r('get', '/saved', 'member', null, (q) =>
    q.rows(`select kind,target from bookmarks where profile_id=$1 order by kind,target`, [q.uid])
  )
  r(
    'post',
    '/saved',
    'member',
    { kind: z.enum(['startup', 'post', 'person', 'opening']), target: id, on: z.boolean() },
    async (q) => {
      const { kind, target, on } = q.b
      if (on) {
        if (kind === 'post') await post(q, target)
        if (kind === 'person') found(await q.one('select id from directory where id=$1', [target]))
        if (kind === 'startup') await project(q, target)
        if (kind === 'opening')
          await listing(
            q,
            found(await q.one('select startup_id from openings where id=$1', [target])).startup_id
          )
      }
      await q.rows(
        on
          ? 'insert into bookmarks values ($1,$2,$3) on conflict do nothing'
          : 'delete from bookmarks where profile_id=$1 and kind=$2 and target=$3',
        [q.uid, kind, target]
      )
    }
  )
  r('get', '/notifications', 'account', null, (q) =>
    q.rows('select * from notifications where recipient_id=$1 order by id desc limit 60', [q.uid])
  )
  r('get', '/notifications/feed', 'account', null, async (q) => {
    const { filter, limit, before } = z
      .strictObject({
        filter: z.enum(['all', 'unread']).default('all'),
        limit: id.max(30).default(20),
        before: id.optional(),
      })
      .parse(q.req.query)
    // Keep the counter and the bulk-read boundary independent of the requested page.
    const { unread, latest } = await q.one(
      'select count(*)::int as unread, max(id) as latest from notifications where recipient_id=$1 and not seen',
      [q.uid]
    )
    const items = await q.rows(
      `select id, body, path, seen, created_at from notifications
       where recipient_id=$1 and ($2::int is null or id < $2) and ($3='all' or not seen)
       order by id desc limit $4`,
      [q.uid, before, filter, limit + 1]
    )
    return { items: items.slice(0, limit), more: items.length > limit, unread, latest }
  })
  r('post', '/notifications/:id/read', 'account', null, async (q) => {
    found(
      await q.one(
        'update notifications set seen=true where recipient_id=$1 and id=$2 returning id',
        [q.uid, q.id]
      )
    )
  })
  r('post', '/notifications/read', 'account', { through: id.optional() }, async (q) => {
    await q.rows(
      'update notifications set seen=true where recipient_id=$1 and not seen and ($2::int is null or id <= $2)',
      [q.uid, q.b.through]
    )
  })
  r('get', '/todos', 'member', null, (q) =>
    q.rows('select * from todos where profile_id=$1 order by due,id', [q.uid])
  )
  r('post', '/todos', 'member', { title: text(160), due: z.iso.date() }, async (q) =>
    q.one('insert into todos(profile_id,title,due) values($1,$2,$3) returning id', [
      q.uid,
      q.b.title,
      q.b.due,
    ])
  )
  r('patch', '/todos/:id', 'member', { done: z.boolean() }, async (q) =>
    found(
      await q.one('update todos set done=$1 where id=$2 and profile_id=$3 returning id', [
        q.b.done,
        q.id,
        q.uid,
      ])
    )
  )
  r('delete', '/todos/:id', 'member', null, async (q) =>
    found(
      await q.one('delete from todos where id=$1 and profile_id=$2 returning id', [q.id, q.uid])
    )
  )
}
