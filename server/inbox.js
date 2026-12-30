import { z } from 'zod'
import { id, need, found, notify, text, serialize } from './core.js'
import { live } from './access.js'

// Match project chat eligibility before exposing any last-message text.
const pairs = `with eligible as (
 select c.id::text as key,c.id as cid,c.kind,c.updated_at,c.startup_id,s.name,o.title,
 p.id other_id,p.role,p.name other_name,v.avatar_key is not null as other_photo,
 'accepted'::text as state,false as incoming
 from connections c join startups s on c.startup_id=s.id
 join directory p on p.id=case when c.sender_id=$1 then c.recipient_id else c.sender_id end
 join profiles v on v.id=p.id join directory owner on owner.id=s.owner_id
 left join openings o on o.id=c.opening_id
 where $1 in (c.sender_id,c.recipient_id) and c.status='accepted' and c.kind<>'access' and not s.archived
 and (c.kind<>'investment' or (s.funding and owner.approved and p.approved and exists(select from directory d where d.id=$1 and d.approved)))
 and (c.kind not in ('investment','mentoring') or not exists(
  select from memberships m where m.startup_id=s.id and m.profile_id=case when s.owner_id=$1 then p.id else $1 end
  and (m.ended_at is null or m.ended_at>now()-interval '180 days')))
 union all
 select 'p'||p.id,c.id,'direct',c.updated_at,null,null,null,p.id,p.role,p.name,v.avatar_key is not null,c.state,c.recipient_id=$1
 from direct_chats c join directory p on p.id=case when c.sender_id=$1 then c.recipient_id else c.sender_id end
 join profiles v on v.id=p.id where $1 in (c.sender_id,c.recipient_id) and c.state<>'declined'
), threads as (
 select e.*,case when kind='direct' then
  (select count(*)::int from direct_messages m where m.chat_id=e.cid and m.author_id=e.other_id and m.read_at is null)
 else (select count(*)::int from messages m where m.connection_id=e.cid and m.author_id=e.other_id and m.read_at is null) end unread
 from eligible e)`
async function peer(q) {
  return found(
    await q.one(
      `select d.id other_id,d.name other_name,d.role,p.avatar_key is not null other_photo,
 'direct' as kind,'p'||d.id as key,c.id cid,coalesce(c.state,'new') state,c.recipient_id=$1 incoming
 from directory d join profiles p on p.id=d.id left join direct_chats c
 on least(c.sender_id,c.recipient_id)=least($1,d.id) and greatest(c.sender_id,c.recipient_id)=greatest($1,d.id)
 where d.id=$2 and d.account_id<>$3`,
      [q.uid, q.id, q.me.account_id]
    )
  )
}
export function inboxRoutes(r) {
  r('get', '/inbox/unread', 'member', null, (q) =>
    q.one(
      pairs +
        ` select coalesce(sum(unread),0)::int total,
 (select count(*)::int from connections c join active_profiles p on p.id=c.sender_id
   where c.recipient_id=$1 and c.status in ('pending','shortlisted')) requests from threads`,
      [q.uid]
    )
  )
  r('get', '/inbox', 'member', null, async (q) => {
    const query = q.req.query
    const limit = 25,
      offset = Math.max(0, Math.min(1000000, parseInt(query.offset) || 0))
    const filter = z
      .enum(['all', 'unread', 'requests', 'projects'])
      .default('all')
      .parse(query.filter)
    const role = z.enum(['', 'general', 'mentor', 'investor']).default('').parse(query.role)
    const rows = await q.rows(
      pairs +
        ` select t.*,case when kind='direct' then
   (select left(m.body,110) from direct_messages m where m.chat_id=t.cid order by id desc limit 1)
   else (select left(m.body,110) from messages m where m.connection_id=t.cid order by id desc limit 1) end as preview
   from threads t where ($2='' or position(lower($2) in lower(concat_ws(' ',other_name,name,title)))>0)
   and ($3='all' or ($3='unread' and unread>0) or ($3='requests' and incoming and state='pending') or ($3='projects' and kind<>'direct'))
   and ($4='' or role=$4) order by updated_at desc,key desc limit $5 offset $6`,
      [
        q.uid,
        String(query.q || '')
          .trim()
          .slice(0, 90),
        filter,
        role,
        limit + 1,
        offset,
      ]
    )
    return { threads: rows.slice(0, limit), more: rows.length > limit }
  })
  r('get', '/inbox/thread/:id', 'member', null, async (q) => {
    if (q.req.query.type === 'person') return peer(q)
    const c = await live(q, q.id)
    return found(
      await q.one(
        pairs +
          ` select t.*,t.cid id,$3::int owner_id,de.state deal from threads t
    left join deals de on de.connection_id=t.cid where key=$2`,
        [q.uid, String(q.id), c.owner_id]
      )
    )
  })
  r(
    'post',
    '/direct/:id/decision',
    'member',
    { state: z.enum(['accepted', 'declined']) },
    async (q) => {
      const p = await peer(q)
      need(
        p.incoming && p.state === 'pending',
        403,
        'Only the recipient can respond to this request.'
      )
      const changed = await q.one(
        "update direct_chats set state=$2,updated_at=now() where id=$1 and state='pending' returning id",
        [p.cid, q.b.state]
      )
      need(changed, 409, 'Request already resolved.')
      await q.rows(
        'update direct_messages set read_at=now() where chat_id=$1 and read_at is null',
        [p.cid]
      )
      if (q.b.state === 'accepted')
        await notify(q, q.id, q.me.name + ' accepted your message request', '/messages/p' + q.uid)
    }
  )
  r('get', '/direct/:id/messages', 'member', null, async (q) => {
    const p = await peer(q)
    if (!p.cid || p.state === 'declined') return []
    return q.rows(
      'select id,body,created_at,author_id,read_at from direct_messages where chat_id=$1 and id<$2 order by id desc limit 100',
      [p.cid, q.req.query.before ? id.parse(q.req.query.before) : 2147483647]
    )
  })
  r('post', '/direct/:id/read', 'member', { through: id }, async (q) => {
    const p = await peer(q)
    need(p.cid && p.state !== 'declined')
    await q.rows(
      'update direct_messages set read_at=now() where chat_id=$1 and author_id=$2 and id<=$3 and read_at is null',
      [p.cid, q.id, q.b.through]
    )
  })
  r('post', '/direct/:id/messages', 'member', { body: text(3500) }, async (q) => {
    await serialize(q, q.uid)
    const p = await peer(q)
    let cid = p.cid
    if (!cid) {
      const sent = await q.one(
        "select count(*)::int n from direct_chats where sender_id=$1 and created_at>now()-interval '24 hours'",
        [q.uid]
      )
      need(sent.n < 20, 429, 'You have reached the daily limit for new conversations.')
      const chat = await q.one(
        'insert into direct_chats(sender_id,recipient_id) values($1,$2) on conflict do nothing returning id',
        [q.uid, q.id]
      )
      need(chat, 409, 'This conversation has changed. Reopen it before sending.')
      cid = chat.id
    } else {
      need(
        p.state === 'accepted',
        403,
        'The recipient needs to accept before the conversation continues.'
      )
      await q.rows('update direct_chats set updated_at=now() where id=$1', [cid])
    }
    const m = await q.one(
      'insert into direct_messages(chat_id,author_id,body) values($1,$2,$3) returning id',
      [cid, q.uid, q.b.body]
    )
    await notify(
      q,
      q.id,
      (p.cid ? 'Message from ' : 'Message request from ') + q.me.name,
      '/messages/p' + q.uid
    )
    return m
  })
}
