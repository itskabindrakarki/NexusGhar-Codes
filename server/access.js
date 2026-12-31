import { need, found, approved, serialize } from './core.js'
// $1 = profile, $2 = role, $3 = account. Always supply all three values.
export const visible = `(s.removed_at is null and (s.owner_id=$1 or exists(select from memberships m where m.startup_id=s.id and m.profile_id=$1 and m.ended_at is null) or
 (not s.archived and exists(select from directory d where d.id=s.owner_id and d.account_id<>$3) and
 ((s.visibility<>'invite' and $2=any(s.audience) and ($2<>'investor' or s.funding and exists(select from directory d where d.id=s.owner_id and d.approved))) or
 exists(select from connections c where c.startup_id=s.id and $1 in (c.sender_id,c.recipient_id) and c.status in ('pending','shortlisted','accepted'))))))`
export const viewer = (q) => [q.uid, q.me.role, q.me.account_id]
// Listing-level access covers shared logos, hiring and analytics. Venture-only
// tools always go through project(), including for the listing owner.
export async function project(q, sid, permission = 'read') {
  const s = await listing(q, sid, permission)
  need(!s.is_company, 404, 'Startup unavailable.')
  return s
}
export async function listing(q, sid, permission = 'read') {
  const s = found(
    await q.one(
      `select s.*,(select version from startup_logos where startup_id=s.id) logo_version,exists(select from memberships where startup_id=s.id and profile_id=$1 and ended_at is null) teammate,
 exists(select from connections where startup_id=s.id and sender_id=$1 and kind='access' and status='accepted') granted
 from startups s where s.id=$4 and ${visible} for share of s`,
      [...viewer(q), sid]
    )
  )
  const owner = s.owner_id === q.uid
  if (permission === 'owner') need(owner)
  if (permission === 'team') need(owner || s.teammate)
  if (permission !== 'read' && permission !== 'owner')
    need(!s.archived, 409, 'This startup is archived.')
  if (!owner && !s.teammate && !s.granted && s.visibility !== 'public') {
    delete s.solution
    delete s.problem
  }
  return s
}
export async function noConflict(q, sid, account) {
  const conflict = await q.one(
    `select p.id from profiles p where account_id=$2 and (exists(select from startups where id=$1 and owner_id=p.id)
 or exists(select from memberships where startup_id=$1 and profile_id=p.id and (ended_at is null or ended_at>now()-interval '180 days')))`,
    [sid, account]
  )
  need(!conflict, 403, 'A current or recent team role conflicts with this request.')
}
export async function limit(q, kind) {
  await serialize(q, q.me.account_id)
  const verified = approved(q.me)
  const isListing = kind === 'startup' || kind === 'company'
  const max = isListing
    ? verified
      ? 10
      : 2
    : kind === 'investment'
      ? verified
        ? 5
        : 0
      : kind === 'mentoring'
        ? verified
          ? 5
          : 2
        : verified
          ? 15
          : 3
  const result = isListing
    ? await q.one(
        'select count(*) n from startups where owner_id=$1 and not archived and is_company=$2',
        [q.uid, kind === 'company']
      )
    : await q.one(
        `select count(*) n from connections where sender_id=$1 and kind=$2 and created_at>now()-$3::interval`,
        [q.uid, kind, ['investment', 'mentoring'].includes(kind) ? '7 days' : '24 hours']
      )
  need(+result.n < max, 409, 'Account limit reached. Check your verification or try again later.')
}
export async function connection(q, cid, lock = false) {
  const c = found(
    await q.one(
      `select c.*,s.owner_id,s.name,s.archived,s.funding,s.is_company from connections c join startups s on s.id=c.startup_id where c.id=$1 and s.removed_at is null and $2 in (sender_id,recipient_id) ${lock ? 'for update of c' : ''}`,
      [cid, q.uid]
    )
  )
  c.other = c.sender_id === q.uid ? c.recipient_id : c.sender_id
  return c
}
export async function live(
  q,
  cid,
  allowed = ['application', 'invitation', 'investment', 'mentoring']
) {
  const c = await connection(q, cid)
  need(
    !c.archived && c.status === 'accepted' && allowed.includes(c.kind),
    403,
    'An active, accepted connection is required.'
  )
  const users = await q.rows(
    'select id,role,account_id,approved from directory where id=any($1::int[])',
    [[c.sender_id, c.recipient_id]]
  )
  need(users.length === 2)
  if (c.kind === 'investment') need(c.funding && users.every((p) => p.approved))
  if (['investment', 'mentoring'].includes(c.kind))
    await noConflict(q, c.startup_id, users.find((p) => p.role !== 'general').account_id)
  return c
}
export const pagination = (q) => [
  Math.min(100, Math.max(1, parseInt(q.req.query.limit) || 40)),
  Math.min(100000, Math.max(0, parseInt(q.req.query.offset) || 0)),
]
