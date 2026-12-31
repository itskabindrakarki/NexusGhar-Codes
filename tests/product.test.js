import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import dotenv from 'dotenv'
import request from 'supertest'
import pg from 'pg'
import fs from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
dotenv.config({ quiet: true })
const url = process.env.TEST_DATABASE_URL
if (
  !url ||
  !new URL(url).pathname.endsWith('_test') ||
  process.env.NODE_ENV === 'production' ||
  url === process.env.DATABASE_URL
)
  throw Error('Use a separate TEST_DATABASE_URL whose database ends in _test.')
const schema = 'suite_' + randomBytes(8).toString('hex')
const master = new pg.Client({ connectionString: url })
await master.connect()
await master.query(`create schema ${schema}`)
Object.assign(process.env, {
  DATABASE_URL: url,
  PGOPTIONS: `-c search_path=${schema}`,
  NODE_ENV: 'test',
  UPLOAD_DIR: '.local/' + schema,
})
const { pool, db } = await import('../server/db.js')
after(async () => {
  await pool.end()
  await master.query(`drop schema ${schema} cascade`)
  await master.end()
  await fs.rm('.local/' + schema, { recursive: true, force: true })
})
const { app } = await import('../server/index.js')
const { migrate } = await import('../database/migrate.js')
await migrate()
await migrate()
const origin = process.env.APP_ORIGIN,
  pass = 'Fictional-test-only-748'
function user() {
  const agent = request.agent(app)
  const send = async (method, path, body, status = 200, photo = null) => {
    let req = agent[method]('/api/v1' + path)
      .set('Origin', origin)
      .set('X-Nexus', '1')
    if (send.token) req.set('Authorization', 'Bearer ' + send.token)
    if (photo) {
      req = req.field(body)
      for (const [key, buffer] of Object.entries(Buffer.isBuffer(photo) ? { file: photo } : photo))
        req = req.attach(key, buffer, 'test.png')
    } else if (body) req = req.send(body)
    const res = await req
    assert.equal(
      res.status,
      status,
      `${method} ${path} returned ${res.status} ${res.body.error?.message || ''}`
    )
    if (res.body?.data?.token) {
      send.token = res.body.data.token
      send.cookie = res.headers['set-cookie'][0].split(';')[0]
      send.id = res.body.data.profile
    }
    return res.body.data ?? res.body
  }
  return send
}
async function person(name, role = 'general') {
  const u = user(),
    email = name + '@example.test'
  await u('post', '/auth/register', { name, email, role, password: pass })
  const a = await db.one('select id from accounts where email=$1', [email])
  const raw = await fs.readFile('.local/test-mail/' + a.id + '-verify.txt', 'utf8')
  const token = raw.split('#')[1].split('\n')[0]
  await u('post', '/auth/verify', { token })
  await u('post', '/auth/verify', { token }, 400)
  await u('post', '/auth/login', { email, role, password: pass })
  return u
}
const project = {
  name: 'Test Farm',
  category: 'Agriculture',
  city: 'Pokhara',
  summary: 'Grower market',
  solution: 'Secret prototype',
  stage: 'Idea',
  visibility: 'private',
  audience: ['general', 'mentor', 'investor'],
  funding: false,
  goal: 0,
  showcase: false,
}
test('New installations start empty and never create a default administrator', async () => {
  for (const table of [
    'accounts',
    'profiles',
    'startups',
    'posts',
    'openings',
    'memberships',
    'work',
    'connections',
    'messages',
    'visits',
  ]) {
    assert.equal((await db.one(`select count(*)::int as n from ${table}`)).n, 0, table)
  }
  const visitor = user()
  assert.deepEqual(await visitor('get', '/showcase'), [])
  await visitor(
    'post',
    '/auth/register',
    { name: 'Staff', email: 'admin@local.test', password: pass, role: 'admin' },
    400
  )
  assert.equal((await db.one('select count(*)::int n from accounts')).n, 0)
})
test('A real registration waits for a one-use link and keeps one account on repeated submission', async () => {
  const u = user(),
    reg = { name: 'New Member', email: 'First@local.test', password: pass, role: 'general' }
  const first = await u('post', '/auth/register', reg)
  assert.equal(first.delivery, 'local')
  assert.equal(first.token, undefined)
  const { name, ...credentials } = reg
  await u('post', '/auth/login', credentials, 403)
  assert.deepEqual(await u('post', '/auth/register', reg), first)
  const { id } = await db.one("select id from accounts where email='first@local.test'")
  const mail = async () => fs.readFile(`.local/test-mail/${id}-verify.txt`, 'utf8')
  const token = async () => (await mail()).split('#')[1].split('\n')[0]
  const old = await token()
  await u('post', '/auth/send-verify', { email: reg.email })
  await u('post', '/auth/verify', { token: old }, 400)
  const value = await token()
  await u('post', '/auth/verify', { token: value })
  await u('post', '/auth/login', credentials)
  const me = await u('get', '/me')
  assert.equal(me.profile.role, 'general')
  assert.equal(me.roles.length, 1)
  assert.deepEqual(await u('get', '/posts'), [])
  assert.deepEqual(await u('get', '/people'), [])
  assert.deepEqual(await u('get', '/startups'), [])
  await u('get', '/admin', null, 403)
})
test('Verified email, CSRF, role separation, refresh replay and logout', async () => {
  await request(app).post('/api/v1/auth/register').send({}).expect(403)
  const p = await person('account')
  await p('post', '/auth/roles', { role: 'mentor' }, 404)
  await p('post', '/auth/switch', { profile: p.id }, 404)
  assert.equal((await p('get', '/me')).roles.length, 1)
  const old = p.cookie
  await p('post', '/auth/refresh')
  await request(app)
    .post('/api/v1/auth/refresh')
    .set('Cookie', old)
    .set('Origin', origin)
    .set('X-Nexus', '1')
    .expect(401)
  await p('get', '/me', null, 401)
})
test('Founder, teammate, mentor, investor and staff workflow', async () => {
  const f = await person('farmer'),
    d = await person('dev'),
    m = await person('teacher', 'mentor'),
    i = await person('angel', 'investor'),
    a = await person('staff')
  await db.rows("update profiles set role='admin' where id=$1", [a.id])
  await f('get', '/admin', null, 403)
  const image = await fs.readFile('client/public/img/nexusghar.png')
  for (const u of [m, i, f]) {
    await u('post', '/me/verification', { evidence: 'Fictional reference' }, 200, {
      portrait: image,
      passport: image,
    })
    await a('patch', '/admin/profiles/' + u.id, { status: 'approved', reason: 'Test only' })
  }
  const { id } = await f('post', '/startups', project),
    s = '/startups/' + id
  assert.equal((await user()('get', '/showcase')).length, 0)
  assert.equal((await d('get', s)).solution, undefined)
  await d('get', s + '/workspace', null, 403)
  const { id: access } = await d('post', '/connections', {
    kind: 'access',
    startup: id,
    note: 'Show me',
  })
  await f('patch', '/connections/' + access, { status: 'accepted' })
  assert.equal((await d('get', s)).solution, project.solution)
  await f('patch', '/connections/' + access, { status: 'closed' })
  assert.equal((await d('get', s)).solution, undefined)
  const milestones = []
  await f('post', s + '/work', {
    kind: 'validation',
    title: 'Interviews',
    body: '4 growers interviewed',
    due: '2026-01-01',
  })
  for (let n = 0; n < 4; n++)
    milestones.push(await f('post', s + '/work', { kind: 'milestone', title: 'Milestone ' + n }))
  await f('patch', '/work/' + milestones[0].id, { state: 'done' })
  assert.equal((await f('get', s + '/workspace')).progress.percent, 25)
  const o = await f('post', s + '/openings', {
    title: 'Developer',
    kind: 'Team member',
    pay: 'Equity only',
    terms: '2% proposed',
    description: 'Prototype',
    hours: 10,
    location: 'Remote',
  })
  assert.equal((await d('get', '/openings?interest=Agriculture')).length, 1)
  const t = await d('post', '/connections', {
    kind: 'application',
    startup: id,
    opening: o.id,
    note: 'I can help',
  })
  await f('patch', '/connections/' + t.id, { status: 'accepted' })
  assert((await d('get', s + '/workspace')).team.length === 2)
  const c = await f('post', '/connections', {
    kind: 'mentoring',
    startup: id,
    target: m.id,
    note: 'Review pricing',
  })
  const mentor = '/connections/' + c.id
  await m('post', mentor + '/messages', { body: 'Premature' }, 403)
  await m('patch', mentor, { status: 'accepted' })
  const task = await m('post', mentor + '/proposal', {
    kind: 'task',
    title: 'Pilot',
    body: 'Try a pilot',
  })
  await f('patch', '/work/' + task.id, { state: 'open', assignee: d.id })
  await d('patch', '/work/' + task.id, { state: 'done' })
  await m('post', mentor + '/meetings', {
    title: 'Feedback',
    starts_at: new Date(Date.now() + 86400000).toISOString(),
  })
  const [booking] = await f('get', '/meetings')
  await f('patch', '/meetings/' + booking.id, { status: 'confirmed' })
  await f('patch', s, { ...project, funding: true, goal: 20000 })
  const inv = await i('post', '/connections', {
    kind: 'investment',
    startup: id,
    note: 'Interested',
  })
  const path = '/connections/' + inv.id
  await f('patch', path, { status: 'accepted' })
  await i('post', path + '/messages', { body: 'Ready to talk' })
  assert.equal((await f('get', path + '/messages'))[0].body, 'Ready to talk')
  const projectThread = await f('get', '/inbox/thread/' + inv.id)
  assert.equal(projectThread.other_id, i.id)
  assert.equal(projectThread.owner_id, f.id)
  const projectInbox = await f('get', '/inbox?filter=projects&role=investor')
  assert.equal(projectInbox.threads[0].preview, 'Ready to talk')
  await d('get', '/inbox/thread/' + inv.id, null, 404)
  await d('get', path + '/messages', null, 404)
  await f('post', s + '/files', { name: 'bad' }, 400, Buffer.from('invalid'))
  const doc = await f(
    'post',
    s + '/files',
    { name: 'Slide' },
    200,
    await fs.readFile('client/public/img/nexusghar.png')
  )
  await i('get', '/files/' + doc.id, null, 404)
  const g = await f('post', '/files/' + doc.id + '/grants', {
    connection: inv.id,
    purpose: 'Pilot review',
    days: 3,
  })
  assert((await i('get', '/files/' + doc.id)).length > 10)
  await f('delete', '/grants/' + g.id)
  await i('get', '/files/' + doc.id, null, 404)
  await i('post', path + '/deal', { amount: 100 })
  assert.equal((await f('post', path + '/deal', { amount: 100 })).state, 'under_review')
  await a('patch', '/admin/deals/' + inv.id, { state: 'confirmed' })
  await f('patch', mentor, { status: 'completed' })
  await f('post', mentor + '/review', { stars: 5, note: 'Great' })
  assert.equal((await f('get', '/people/' + m.id)).reviews.length, 1)
  for (const endpoint of [
    '/startups',
    '/people',
    '/connections',
    '/saved',
    '/views',
    '/notifications',
    '/todos',
    '/posts',
    '/me',
  ])
    await f('get', endpoint)
  assert.equal((await a('get', '/admin')).deals[0].state, 'confirmed')
})
test('Privacy, social actions, independent plans and quota boundaries', async () => {
  const p = await person('designer'),
    f = await person('viewer')
  const results = await Promise.all(
    [0, 1, 2].map(async (n) =>
      request(app)
        .post('/api/v1/startups')
        .set('X-Nexus', '1')
        .set('Origin', origin)
        .set('Authorization', 'Bearer ' + p.token)
        .send({ ...project, visibility: 'invite', name: 'Private ' + n })
    )
  )
  assert.equal(results.filter((r) => r.status === 200).length, 2)
  const s = results.find((r) => r.status === 200).body.data.id
  await f('get', '/startups/' + s, null, 404)
  const post = await p('post', '/posts', { body: 'A thought', kind: 'Idea' })
  const path = '/posts/' + post.id
  await f('post', path + '/like', { on: true })
  await f('post', path + '/like', { on: true })
  await f('post', path + '/comments', { body: 'Good morning' })
  assert.equal((await p('get', '/posts'))[0].likes, 1)
  assert.equal((await p('get', path + '/comments')).length, 1)
  await f('delete', path, null, 404)
  await p('delete', path)
  assert.equal((await p('get', '/me')).profile.plan, 'free')
})
test('Credentials, profile photo permissions and Nepal-day view deduplication', async () => {
  const f = await person('credentials'),
    viewer = await person('visit'),
    m = await person('pending', 'mentor')
  const item = {
    title: 'Distributed systems',
    org: 'Training lab',
    year: 2024,
    url: 'https://example.org/credential',
    description: 'Workshop',
  }
  const edit = {
    name: 'Profile tester',
    skills: ['TypeScript'],
    interests: ['Education'],
    hours: 6,
    available: true,
    certificates: [item],
    achievements: [],
  }
  await f('patch', '/me', { ...edit, plan: 'team' }, 400)
  await f('patch', '/me', edit)
  const path = '/people/' + f.id
  const profile = await viewer('get', path)
  assert.deepEqual(profile.certificates, [item])
  assert.equal(profile.email, undefined)
  await f('post', '/me/photo', {}, 200, await fs.readFile('client/public/img/nexusghar.png'))
  await m('get', path + '/photo', null, 403)
  const other = await viewer('get', path)
  assert.equal(other.has_avatar, true)
  assert.equal(other.avatar_key, undefined)
  assert((await viewer('get', path + '/photo')).length > 0)
  await f('delete', '/me/photo')
  await viewer('get', path + '/photo', null, 404)
  for (const u of [viewer, f, viewer]) await u('post', '/visits', { kind: 'profile', target: f.id })
  assert.equal((await f('get', '/views'))[0].views, 1)
})
test('An invitation requires an existing startup role. Removal ends teammate access.', async () => {
  const f = await person('maker'),
    d = await person('applicant')
  const { id } = await f('post', '/startups', project),
    base = '/startups/' + id
  const invite = { startup: id, kind: 'invitation', note: 'Can you help?', target: d.id }
  await f('post', '/connections', invite, 403)
  const role = await f('post', base + '/openings', {
    title: 'Engineer',
    kind: 'Project contributor',
    pay: 'Pay + equity',
    terms: 'NPR 20,000 and 1%',
    description: 'Prototype',
    hours: 10,
    location: 'Remote',
  })
  const c = await f('post', '/connections', { ...invite, opening: role.id })
  await d('patch', '/connections/' + c.id, { status: 'accepted' })
  await d('get', base + '/workspace')
  await d('post', base + '/archive', { archived: true }, 404)
  await f('delete', base + '/team/' + d.id)
  await d('get', base + '/workspace', null, 403)
  assert.equal((await d('get', base)).solution, undefined)
  await f('post', base + '/archive', { archived: true })
  await d('get', base, null, 404)
})
test('Password recovery is single-use and revokes active sessions', async () => {
  const p = await person('recover'),
    email = 'recover@example.test'
  await p('post', '/auth/send-reset', { email })
  const id = (await db.one('select id from accounts where email=$1', [email])).id
  const mail = await fs.readFile('.local/test-mail/' + id + '-reset.txt', 'utf8')
  const data = { token: mail.split('#')[1].split('\n')[0], password: pass + 'b' }
  await user()('post', '/auth/reset', data)
  await user()('post', '/auth/reset', data, 400)
  await p('get', '/me', null, 401)
  await user()('post', '/auth/login', { email, password: pass, role: 'general' }, 401)
  const renewed = user()
  await renewed('post', '/auth/login', { email, password: data.password, role: 'general' })
  await renewed('post', '/auth/logout-all')
  await renewed('get', '/me', null, 401)
})
test('Approved mentors and investors have read-only discovery with the startup audience rules', async () => {
  const owner = await person('roleowner'),
    m = await person('rolementor', 'mentor'),
    i = await person('roleinvestor', 'investor')
  await m('get', '/openings', null, 403)
  await i('get', '/openings', null, 403)
  await db.rows("update profiles set status='approved' where id=any($1::int[])", [
    [owner.id, m.id, i.id],
  ])
  const startup = await owner('post', '/startups', { ...project, funding: true, goal: 50000 })
  const url = '/startups/' + startup.id + '/openings'
  const spec = {
    title: 'Research assistant',
    kind: 'Team member',
    pay: 'Paid',
    terms: 'NPR 40,000',
    description: 'Research',
    hours: 12,
    location: 'Kathmandu',
  }
  const opening = await owner('post', url, spec)
  const list = '/openings?one=' + opening.id
  for (const specialist of [m, i]) {
    assert.equal((await specialist('get', list))[0].title, spec.title)
    await specialist('post', '/startups', project, 403)
    await specialist('post', url, spec, 403)
    await specialist(
      'post',
      '/connections',
      { kind: 'application', startup: startup.id, opening: opening.id, note: 'Testing' },
      403
    )
    await specialist('patch', '/openings/' + opening.id, { open: false }, 403)
  }
  await owner('patch', '/startups/' + startup.id, { ...project, audience: ['general'] })
  for (const specialist of [m, i]) assert.deepEqual(await specialist('get', list), [])
})
test('All three roles keep independent details and portraits. Only shared fields can be seen by other members.', async () => {
  const owner = await person('writer'),
    viewer = await person('reader')
  const img = await fs.readFile('client/public/img/nexusghar.png')
  const general = {
    name: 'Designer',
    skills: ['Research'],
    interests: ['Agriculture'],
    hours: 14,
    available: true,
    certificates: [],
    achievements: [],
  }
  const details = {
    role: 'general',
    organization: 'Design Lab',
    languages: ['Nepali', 'English'],
    website: 'https://example.org/design',
    linkedin: 'https://www.linkedin.com/in/designer',
    experience: 4,
    education: 'Kathmandu',
    workMode: 'Hybrid',
    lookingFor: ['Co-founder', 'Paid work'],
  }
  for (const bad of [
    { ...details, role: 'investor' },
    { role: 'mentor' },
    { ...details, account_id: 4 },
    { ...details, website: 'javascript:alert(1)' },
    { ...details, linkedin: 'https://not-linkedin.invalid/test' },
    { ...details, linkedin: 'invalid' },
  ])
    await owner('patch', '/me', { ...general, details: bad }, 400)
  await owner('patch', '/me', { ...general, details })
  await owner('post', '/me/photo', {}, 200, img)
  await owner('patch', '/me', {
    ...general,
    achievements: [{ title: 'Joined', org: 'Lab', year: 2025 }],
  })
  await owner('post', '/me/verification', { evidence: 'Private verification reference' }, 200, {
    portrait: img,
    license: img,
  })
  const profile = await viewer('get', '/people/' + owner.id)
  assert.deepEqual(profile.details, details)
  for (const k of ['email', 'evidence', 'review_note', 'avatar_key', 'account_id', 'status'])
    assert.equal(profile[k], undefined)
  assert.equal(profile.has_avatar, true)
  await viewer('post', '/people/' + owner.id + '/follow', { on: true })
  assert.equal((await viewer('get', '/people/' + owner.id)).followers, 1)
  assert.equal((await owner('get', '/people/' + viewer.id)).following_count, 1)
  for (const role of ['mentor', 'investor']) {
    const owner = await person('independent' + role, role)
    const profile = owner.id
    assert.deepEqual((await owner('get', '/me')).profile.details, {})
    assert.equal((await owner('get', '/me')).profile.has_avatar, false)
    const roleFields =
      role === 'mentor'
        ? { role, sessionMode: 'Online', duration: '45 minutes', stages: ['Prototype'] }
        : {
            role,
            stages: ['Market Launch'],
            investorType: 'Angel investor',
            ticketMin: 10000,
            ticketMax: 300000,
          }
    if (role === 'investor')
      await owner('patch', '/me', { ...general, details: { ...roleFields, ticketMax: 1 } }, 400)
    await owner('patch', '/me', { ...general, details: roleFields })
    await owner('post', '/me/photo', {}, 200, img)
    await viewer('get', '/people/' + profile, null, 404)
    await viewer('get', '/people/' + profile + '/photo', null, 404)
    await db.rows("update profiles set status='approved' where id=$1", [profile])
    const memberInfo = await viewer('get', '/people/' + profile)
    for (const k of Object.keys(roleFields)) assert.deepEqual(memberInfo.details[k], roleFields[k])
    assert.ok((await viewer('get', '/people/' + profile + '/photo')).length)
    await owner('delete', '/me/photo')
    assert.equal((await owner('get', '/me')).profile.has_avatar, false)
  }
  assert.deepEqual((await viewer('get', '/people/' + profile.id)).details, details)
  assert.ok((await viewer('get', '/people/' + profile.id + '/photo')).length)
})
test('Profiles filter ideas and photos before pagination and keep hidden posts hidden', async () => {
  const p = await person('creator'),
    reader = await person('observer')
  const add = await p(
    'post',
    '/posts',
    { kind: 'Idea', body: 'Earlier idea' },
    200,
    await fs.readFile('client/public/img/nexusghar.png')
  )
  await db.rows(
    "insert into posts (author_id,kind,body) select $1,'Update','Recent' from generate_series(1,45)",
    [p.id]
  )
  const prefix = '/posts?author=' + p.id
  assert.equal((await reader('get', prefix)).length, 40)
  for (const section of ['ideas', 'photos'])
    assert.deepEqual(
      (await reader('get', prefix + '&section=' + section)).map((x) => x.id),
      [add.id]
    )
  await db.rows('update posts set hidden=true where id=$1', [add.id])
  for (const section of ['ideas', 'photos'])
    assert.deepEqual(await reader('get', prefix + '&section=' + section), [])
  await reader('get', prefix + '&section=unlisted', null, 400)
})
test('Startup highlights are explicit, public, limited to three and rechecked for each audience', async () => {
  const founder = await person('curationfounder'),
    mentor = await person('curationmentor', 'mentor'),
    investor = await person('curationinvestor', 'investor'),
    visitor = await person('visitor')
  await db.rows("update profiles set status='approved' where id=any($1::int[])", [
    [founder.id, mentor.id, investor.id],
  ])
  const eligible = { ...project, visibility: 'public', funding: true, goal: 34000 }
  const add = async (i, props) =>
    (await founder('post', '/startups', { ...eligible, name: 'Project ' + i, ...props })).id
  const first = await add(1),
    second = await add(2),
    third = await add(3),
    fourth = await add(4)
  const secret = await add(5, { visibility: 'private' }),
    restricted = await add(6, { audience: ['mentor', 'investor'] })
  const picks = (u, p) => u('get', '/startups?featuredBy=' + p.id)
  const feature = (u, startup, on = true, status = 200) =>
    u('post', '/me/featured', { startup, on }, status)
  await feature(founder, first, true, 403)
  for (const p of [investor, mentor]) {
    assert.deepEqual(await picks(visitor, p), [])
    await feature(p, secret, true, 404)
    for (const sid of [first, second, restricted]) await feature(p, sid)
    await feature(p, third, true, 409)
    assert.equal((await picks(visitor, p)).length, 2)
    assert.equal((await picks(p, p)).length, 3)
    await feature(p, first, false)
    await feature(p, fourth)
    assert.equal((await picks(visitor, p)).length, 2)
  }
  await founder('patch', '/startups/' + fourth, { ...eligible, visibility: 'private' })
  for (const p of [investor, mentor])
    assert.deepEqual(
      (await picks(visitor, p)).map((r) => r.id),
      [second]
    )
  await founder('patch', '/startups/' + second, { ...eligible, funding: false, goal: 0 })
  assert.deepEqual(await picks(visitor, investor), [])
  assert.equal((await picks(visitor, mentor)).length, 1)
  await founder('post', '/startups/' + second + '/archive', { archived: true })
  assert.deepEqual(await picks(visitor, mentor), [])
})
test('Traffic counts distinct visitors by Nepal day and never returns private identities', async () => {
  const f = await person('trafficowner'),
    a = await person('traffica'),
    b = await person('trafficb')
  const { id } = await f('post', '/startups', project)
  for (const v of [a, a, b, f]) await v('post', '/visits', { kind: 'startup', target: id })
  await db.rows(
    `insert into visits(viewer,kind,target,day) select $1,'startup',$2,(now() at time zone 'Asia/Kathmandu')::date-n from unnest(array[2,8,30]) n`,
    [a.id, id]
  )
  const old = await person('trafficold')
  await db.rows(
    `insert into visits(viewer,kind,target,day) values($1,'startup',$2,(now() at time zone 'Asia/Kathmandu')::date-9)`,
    [old.id, id]
  )
  const stats = await f('get', '/views/summary')
  assert.deepEqual(stats.visitors, [{ kind: 'startup', target: id, monthly: 3, weekly: 2 }])
  assert.deepEqual(
    stats.rows.map((v) => v.views),
    [2, 1, 1, 1]
  )
  assert.equal(stats.rows[0].day, stats.today)
  assert.deepEqual(Object.keys(stats.rows[0]).sort(), [
    'day',
    'kind',
    'target',
    'viewer_role',
    'views',
  ])
  assert.deepEqual((await b('get', '/views/summary')).rows, [])
})
test('Personal workspace, assignee transitions and resource notes are scoped to current teams', async () => {
  const f = await person('boardowner'),
    m = await person('boardmember'),
    b = await person('boardvisitor')
  const { id } = await f('post', '/startups', project),
    base = '/startups/' + id
  await db.rows("insert into memberships(startup_id,profile_id,title) values($1,$2,'Engineer')", [
    id,
    m.id,
  ])
  const { id: task } = await f('post', base + '/work', {
    kind: 'task',
    title: 'Team check-in',
    assignee: m.id,
  })
  const w = '/work/' + task
  await f('post', base + '/work', { kind: 'resource', title: 'Brief', body: 'Only for this team' })
  assert.equal((await f('get', '/my-work')).tasks.length, 0)
  assert.equal((await m('get', '/my-work')).tasks[0].name, project.name)
  assert.deepEqual(await b('get', '/my-work'), { teams: [], tasks: [] })
  await b('get', base + '/workspace', null, 403)
  await m('patch', w, { state: 'in_progress', title: 'Unauthorized edit' }, 403)
  await m('patch', w, { state: 'archived' }, 403)
  for (const state of ['in_progress', 'done', 'open']) {
    await m('patch', w, { state })
    assert.equal((await m('get', '/my-work')).tasks[0].state, state)
  }
  await f('delete', base + '/team/' + m.id)
  assert.deepEqual(await m('get', '/my-work'), { teams: [], tasks: [] })
  await m('patch', w, { state: 'done' }, 403)
})
test('Account growth counts a member once after duplicate registration', async () => {
  const a = await person('statsadmin')
  await db.rows("update profiles set role='admin' where id=$1", [a.id])
  const total = async () => {
    const r = await a('get', '/admin')
    const count = r.registrations.reduce((acc, x) => acc + x.total, 0)
    assert.equal(+r.counts.accounts, count)
    return count
  }
  const before = await total(),
    member = await person('multirole')
  await member('post', '/auth/register', {
    email: 'multirole@example.test',
    name: 'Duplicate',
    role: 'mentor',
    password: pass,
  })
  assert.equal(await total(), before + 1)
  await member('get', '/admin', null, 403)
})

test('Private draft is isolated, rejects stale edits and clears on publication', async () => {
  const owner = await person('draftowner'),
    other = await person('draftother')
  const { version } = await owner('post', '/my-draft', { draft: project, version: 0 })
  assert.equal((await other('get', '/my-draft')).version, 0)
  assert.equal((await owner('get', '/my-draft')).draft.solution, project.solution)
  assert.deepEqual(await owner('get', '/startups?mine=yes'), [])
  await owner('post', '/my-draft', { draft: project, version: 0 }, 409)
  const newer = await owner('post', '/my-draft', { draft: project, version })
  await owner('post', '/startups', { ...project, draftVersion: version }, 409)
  assert.deepEqual(await owner('get', '/startups?mine=yes'), [])
  await owner('post', '/startups', { ...project, draftVersion: newer.version })
  assert.equal((await owner('get', '/my-draft')).version, 0)
  const next = await owner('post', '/my-draft', { draft: project, version: 0 })
  await owner('delete', '/my-draft', { version }, 409)
  assert.equal((await owner('get', '/my-draft')).version, next.version)
})
async function pinFromFile(id, purpose) {
  const contents = await fs.readFile(`.local/test-mail/${id}-${purpose}-code.txt`, 'utf8')
  return contents.match(/code: (\d{6})/)[1]
}
test('One verified phone account across formats, protected reset and expiring codes', async () => {
  const member = user()
  const input = { phone: '980 000 1234', name: 'Phone member', role: 'general', password: pass }
  const contact = { phone: '+9779800001234' }
  await member('post', '/auth/register', { ...input, email: 'mixed@example.test' }, 400)
  await member('post', '/auth/register', { ...input, phone: '12345' }, 400)
  const registered = await member('post', '/auth/register', input)
  assert.equal(registered.delivery, 'local')
  const account = await db.one('select * from accounts where phone=$1', [contact.phone])
  assert.equal(account.email, null)
  await member('post', '/auth/register', { ...input, ...contact, role: 'investor' })
  assert.equal(
    (await db.one('select count(*)::int n from accounts where phone=$1', [contact.phone])).n,
    1
  )
  await member('post', '/auth/login', { ...contact, password: pass }, 403)
  const code = await pinFromFile(account.id, 'verify')
  await member('post', '/auth/phone-verify', { ...contact, code: '000000' }, 400)
  await member('post', '/auth/phone-verify', { ...contact, code })
  await member('post', '/auth/phone-verify', { ...contact, code }, 400)
  await member('post', '/auth/login', { phone: '9779800001234', password: pass })
  assert.equal((await member('get', '/me')).profile.role, 'general')
  await member('post', '/auth/send-reset', contact)
  const reset = await pinFromFile(account.id, 'reset')
  const newpass = pass + '-new'
  await member('post', '/auth/phone-reset', { ...contact, code: reset, password: newpass })
  await member('get', '/me', null, 401)
  await member('post', '/auth/login', { ...contact, password: newpass })
  await member('post', '/auth/send-reset', contact)
  const retry = await pinFromFile(account.id, 'reset')
  for (let i = 0; i < 5; i++)
    await member('post', '/auth/phone-reset', { ...contact, code: '000000', password: pass }, 400)
  await member('post', '/auth/phone-reset', { ...contact, code: retry, password: pass }, 400)
  await db.rows(
    "update contact_codes set expires_at=now()-interval '1 minute' where account_id=$1",
    [account.id]
  )
  await member('post', '/auth/phone-reset', { ...contact, code: retry, password: pass }, 400)
})
test('A held profile can only be recovered by its owner with a new confirmed contact', async () => {
  const owner = await person('earlier'),
    other = await person('outsider')
  const primary = (await owner('get', '/me')).profile.account_id
  const held = await db.one(
    "insert into accounts(legacy_owner,suspended,password_hash) values($1,true,'disabled') returning id",
    [primary]
  )
  const { id } = await db.one(
    "insert into profiles(account_id,name,role) values($1,'Earlier mentor','mentor') returning id",
    [held.id]
  )
  const data = { profile: id, email: 'separate@example.test' }
  await other('post', '/me/recover-profile', data, 404)
  await owner('post', '/me/recover-profile', data)
  const code = await pinFromFile(held.id, 'split')
  await owner(
    'post',
    '/me/recover-profile',
    { ...data, email: 'changed@example.test', code, password: pass },
    400
  )
  await owner('post', '/me/recover-profile', { ...data, code, password: pass })
  assert.deepEqual((await owner('get', '/me')).recoverable, [])
  const recovered = user()
  await recovered('post', '/auth/login', { email: data.email, password: pass })
  assert.equal(recovered.id, id)
})
test('Direct chat requests, consent, ordering, history, access and decline', async () => {
  const a = await person('chatwriter'),
    b = await person('chatreader', 'investor'),
    outsider = await person('chatseparate')
  await db.rows("update profiles set status='approved' where id=$1", [b.id])
  const ab = '/direct/' + b.id,
    ba = '/direct/' + a.id
  assert.equal((await a('get', '/inbox/thread/' + b.id + '?type=person')).state, 'new')
  await a('post', '/direct/' + a.id + '/messages', { body: 'self' }, 404)
  const first = await a('post', ab + '/messages', { body: 'Hello' })
  await a('post', ab + '/messages', { body: 'Please respond' }, 403)
  await a('post', ab + '/decision', { state: 'accepted' }, 403)
  await b('post', ba + '/messages', { body: 'Not yet' }, 403)
  assert.equal((await b('get', '/inbox/unread')).total, 1)
  const inbox = await b('get', '/inbox?filter=requests&q=WRITER')
  assert.equal(inbox.threads[0].preview, 'Hello')
  assert.equal(inbox.threads[0].key, 'p' + a.id)
  assert.deepEqual(await outsider('get', ba + '/messages'), [])
  await outsider('post', ba + '/decision', { state: 'accepted' }, 403)
  await b('post', ba + '/decision', { state: 'accepted' })
  await b('post', ba + '/messages', { body: 'Welcome' })
  const row = (await a('get', '/inbox?filter=unread&role=investor')).threads[0]
  assert.equal(row.other_id, b.id)
  assert.equal(row.preview, 'Welcome')
  const messages = await a('get', ab + '/messages')
  assert.equal(messages.length, 2)
  assert.equal((await a('get', ab + '/messages?before=' + messages[0].id))[0].id, first.id)
  await a('post', ab + '/read', { through: messages[0].id })
  assert.equal((await a('get', '/inbox/unread')).total, 0)
  assert.deepEqual(await a('get', '/connections'), [])
  await outsider('post', ba + '/messages', { body: 'May I?' })
  await a('post', '/direct/' + outsider.id + '/decision', { state: 'declined' })
  await outsider('post', ba + '/messages', { body: 'Attempt' }, 403)
  assert.equal((await outsider('get', '/inbox')).threads.length, 0)
  // Seed a long history and a second page of distinct conversations.
  await db.rows(
    `insert into direct_messages(chat_id,author_id,body)
   select c.id,$2, 'Line '||n from direct_chats c cross join generate_series(1,105) n
   where c.sender_id=$1 and c.recipient_id=$2 order by n`,
    [a.id, b.id]
  )
  const recent = await a('get', ab + '/messages')
  assert.equal(recent.length, 100)
  assert.equal(recent[0].body, 'Line 105')
  const older = await a('get', ab + '/messages?before=' + recent[99].id)
  assert.equal(older.length, 7)
  assert.equal(older[0].body, 'Line 5')
  await a('post', ab + '/read', { through: recent[2].id })
  assert.equal((await a('get', '/inbox/unread')).total, 2)
  await db.rows(
    `with created as (
   insert into accounts(email,password_hash,verified_at)
     select 'chatpage'||n||'@example.test','disabled',now() from generate_series(1,28) n returning id,email
   ), people as (
   insert into profiles(account_id,name,role)
     select id,split_part(email,'@',1),'general' from created returning id)
   insert into direct_chats(sender_id,recipient_id) select id,$1 from people`,
    [a.id]
  )
  const page1 = await a('get', '/inbox'),
    page2 = await a('get', '/inbox?offset=25')
  assert.ok(page1.more && !page2.more)
  assert.equal(page1.threads.length, 25)
  assert.equal(page2.threads.length, 4)
  assert.equal(new Set([...page1.threads, ...page2.threads].map((t) => t.key)).size, 29)
  assert.equal((await a('get', '/inbox?role=investor&q=chatreader')).threads[0].preview, 'Line 105')
})
test('Private ID review enforces both images, staff access, expiry, withdrawal and deletion', async () => {
  const a = await person('docowner'),
    b = await person('docreviewer'),
    viewer = await person('docobserver')
  await db.rows("update profiles set role='admin' where id=$1", [b.id])
  const img = await fs.readFile('client/public/img/nexusghar.png')
  const verify = '/me/verification',
    path = '/admin/profiles/' + a.id
  await a('post', verify, { evidence: 'text alone' }, 400)
  await a('post', verify, {}, 400, { portrait: img })
  await a('post', verify, {}, 400, { citizenship: img })
  await a('post', verify, {}, 400, { portrait: img, passport: Buffer.from('wrong') })
  await a('post', verify, {}, 200, { portrait: img, citizenship: img, passport: img, license: img })
  const count = async () =>
    (await db.one('select count(*)::int n from identity_files where profile_id=$1', [a.id])).n
  assert.equal(await count(), 4)
  await a('get', path + '/identity', null, 403)
  await viewer('get', path + '/proof?kind=passport', null, 403)
  assert.equal((await b('get', path + '/identity')).length, 4)
  const bytes = await b('get', path + '/proof?kind=citizenship')
  assert.equal(bytes.subarray(0, 4).toString(), 'RIFF')
  assert.notDeepEqual(
    (
      await db.one(
        "select content from identity_files where profile_id=$1 and kind='citizenship'",
        [a.id]
      )
    ).content,
    bytes
  )
  await a('delete', verify)
  assert.equal(await count(), 0)
  await a('post', verify, {}, 200, { portrait: img, citizenship: img })
  await db.rows(
    "update identity_files set expires_at=now()-interval '1 hour' where profile_id=$1",
    [a.id]
  )
  await b('patch', path, { status: 'approved', reason: 'late' }, 409)
  const { expireReviews } = await import('../server/verification.js')
  await expireReviews()
  assert.equal(await count(), 0)
  await a('post', verify, {}, 200, { portrait: img, passport: img })
  await b('patch', path, { status: 'approved', reason: 'confirmed' })
  await b('get', path + '/proof?kind=passport', null, 404)
  assert.equal(await count(), 0)
})
test('Follow lists, member ratings and tagged updates respect audience and ownership', async () => {
  const a = await person('networker'),
    b = await person('advisor', 'mentor'),
    c = await person('memberc')
  await db.rows("update profiles set status='approved' where id=$1", [b.id])
  const path = '/people/' + b.id
  await a('post', path + '/follow', { on: true })
  assert.equal((await b('get', path + '/network?list=followers'))[0].id, a.id)
  assert.equal((await c('get', '/people/' + a.id + '/network?list=following'))[0].id, b.id)
  await b('put', path + '/rating', { stars: 5 }, 403)
  await a('put', '/people/' + c.id + '/rating', { stars: 5 }, 403)
  await a('put', path + '/rating', { stars: 4, note: 'A helpful discussion' })
  await a('put', path + '/rating', { stars: 5 })
  await c('put', path + '/rating', { stars: 3 })
  const rated = await b('get', path)
  assert.equal(+rated.rating, 4)
  assert.equal(rated.review_count, 2)
  const { id } = await a('post', '/startups', {
    ...project,
    visibility: 'public',
    audience: ['mentor'],
  })
  const post = { kind: 'Update', startup_id: id, body: 'Ready' }
  await c('post', '/posts', post, 404)
  await a('post', '/posts', post)
  assert.equal((await b('get', '/posts?startup=' + id))[0].startup_name, project.name)
  assert.deepEqual(await c('get', '/posts?startup=' + id), [])
  await a('patch', '/startups/' + id, { ...project })
  await a('post', '/posts', post, 403)
  assert.deepEqual(await b('get', '/posts?startup=' + id), [])
})
test('Encrypted startup logos move from private draft to listing, respect audiences and can be replaced or removed', async () => {
  const a = await person('brandowner'),
    other = await person('brandreader'),
    guest = user()
  const logo = await fs.readFile('client/public/img/nexusghar.png')
  const thing = { ...project, problem: 'Farmers lose produce before pickup.' }
  const form = (v) => ({ values: JSON.stringify(v) })
  const draft = { draft: thing, version: 0 }
  await guest('post', '/my-draft', form(draft), 401, { logo })
  await a('post', '/my-draft', form(draft), 400, { logo: Buffer.from('invalid') })
  const saved = await a('post', '/my-draft', form(draft), 200, { logo })
  assert.ok((await a('get', '/my-draft')).has_logo)
  await a('get', '/my-draft/logo')
  await other('get', '/my-draft/logo', null, 404)
  const revision = await a('post', '/my-draft', { ...draft, version: saved.version })
  await a('post', '/startups', { ...thing, draftVersion: saved.version }, 409)
  const { id } = await a('post', '/startups', { ...thing, draftVersion: revision.version })
  const path = '/startups/' + id
  await a('get', '/my-draft/logo', null, 404)
  assert.ok((await a('get', path)).logo_version)
  assert.equal((await a('get', path)).problem, thing.problem)
  const page = await other('get', path)
  assert.equal(page.problem, undefined)
  assert.equal(page.solution, undefined)
  assert.ok(Buffer.isBuffer(await other('get', path + '/logo')))
  await guest('get', '/showcase/' + id + '/logo', null, 404)
  await other('patch', path, form(thing), 404, { logo })
  const listing = { ...thing, visibility: 'public', showcase: true }
  await a('patch', path, form(listing), 200, { logo })
  const listed = await other('get', path)
  assert.equal(listed.problem, thing.problem)
  assert.notEqual(listed.logo_version, page.logo_version)
  assert.equal(listed.founder_approved, undefined)
  assert.ok((await other('get', '/startups?owner=' + a.id))[0].logo_version)
  await guest('get', '/showcase/' + id + '/logo')
  await a('patch', path, form({ ...listing, name: 'Will fail' }), 400, {
    logo: Buffer.from('invalid'),
  })
  assert.equal((await a('get', path)).name, thing.name)
  await a('patch', path, { ...listing, removeLogo: true })
  await guest('get', '/showcase/' + id + '/logo', null, 404)
  await other('get', path + '/logo', null, 404)
  await a('patch', path, form({ ...thing, visibility: 'invite' }), 200, { logo })
  await other('get', path + '/logo', null, 404)
})
test('Request queue keeps recipients and senders distinct and reports mentor averages in discovery', async () => {
  const owner = await person('queueowner'),
    mentor = await person('queuementor', 'mentor'),
    other = await person('queuethird')
  await db.rows("update profiles set status='approved' where id=$1", [mentor.id])
  const { id } = await owner('post', '/startups', project)
  const c = await owner('post', '/connections', {
    kind: 'mentoring',
    startup: id,
    target: mentor.id,
    note: 'Could you advise us on inventory?',
  })
  assert.equal((await mentor('get', '/inbox/unread')).requests, 1)
  const notice = (await mentor('get', '/notifications/feed')).items[0]
  assert.equal(notice.path, '/requests?focus=' + c.id)
  assert.match(notice.body, /requested your mentorship/)
  assert.equal((await other('get', notice.path)).items.length, 0)
  const inbox = await mentor('get', '/requests')
  assert.equal(inbox.tab, 'review')
  assert.equal(inbox.items[0].other_id, owner.id)
  assert.equal(
    (await owner('get', '/requests?dir=Sent&type=mentoring&startup=' + id)).counts.sent,
    1
  )
  assert.equal((await other('get', '/requests?startup=' + id)).items.length, 0)
  await owner('patch', '/connections/' + c.id, { status: 'accepted' }, 403)
  await mentor('patch', '/connections/' + c.id, { status: 'accepted' })
  assert.equal((await owner('get', '/requests?tab=active')).items[0].id, c.id)
  await other('post', '/connections', {
    kind: 'access',
    startup: id,
    note: 'Could you share the solution?',
  })
  assert.equal((await owner('get', '/requests')).tab, 'review')
  assert.equal((await owner('get', notice.path)).tab, 'active')
  await owner('patch', '/connections/' + c.id, { status: 'completed' })
  assert.equal((await mentor('get', '/requests?tab=history')).counts.history, 1)
  assert.equal((await owner('get', notice.path)).tab, 'history')
  await owner('put', '/people/' + mentor.id + '/rating', { stars: 5 })
  await other('put', '/people/' + mentor.id + '/rating', { stars: 4 })
  const [p] = await owner('get', '/people?role=mentor&q=queuementor')
  assert.equal(+p.rating, 4.5)
  assert.equal(p.review_count, 2)
})
test('Staff actions are scoped, reversible and audited. Removal stops sharing and blocks owner overrides.', async () => {
  const a = await person('staffmod'),
    owner = await person('companymod'),
    m = await person('staffinvitee', 'mentor'),
    viewer = await person('readercompany')
  await db.rows("update profiles set role='admin' where id=$1", [a.id])
  await db.rows("update profiles set status='approved' where id=$1", [m.id])
  const logo = await fs.readFile('client/public/img/nexusghar.png')
  const listing = { ...project, name: 'SampleModeration', visibility: 'public', showcase: true }
  const { id } = await owner('post', '/startups', { values: JSON.stringify(listing) }, 200, {
    logo,
  })
  const path = '/startups/' + id,
    admin = '/admin' + path,
    act = (action) => ({ action, reason: 'Moderation test' })
  await owner('get', '/admin/startups', null, 403)
  await owner('patch', admin, act('remove'), 403)
  await a('patch', admin, { action: 'remove', reason: '' }, 400)
  assert.equal((await a('get', '/admin/startups?view=homepage&q=SampleModeration')).items[0].id, id)
  await a('get', admin + '/logo')
  await a('patch', admin, act('unlist'))
  assert.ok(!(await owner('get', path)).showcase)
  const role = {
    kind: 'Team member',
    title: 'Support',
    pay: 'Paid',
    terms: 'NPR 12000',
    location: 'Remote',
    hours: 6,
    description: 'Support customers',
  }
  const opening = await owner('post', path + '/openings', role)
  await viewer('post', '/connections', {
    kind: 'application',
    startup: id,
    opening: opening.id,
    note: 'My request',
  })
  await a('patch', admin, act('closeRoles'))
  assert.equal((await owner('get', '/requests?tab=history')).items[0].status, 'closed')
  const req = await owner('post', '/connections', {
    kind: 'mentoring',
    startup: id,
    target: m.id,
    note: 'An item',
  })
  const conn = '/connections/' + req.id
  await m('patch', conn, { status: 'accepted' })
  await m('post', conn + '/meetings', {
    title: 'Review',
    starts_at: new Date(Date.now() + 86400000).toISOString(),
  })
  await a('patch', admin, act('remove'))
  await a('patch', admin, act('remove'), 409)
  assert.equal((await a('get', '/admin/startups?view=removed&q=SampleModeration')).items.length, 1)
  for (const member of [owner, m, viewer]) {
    await member('get', path, null, 404)
    await member('get', path + '/logo', null, 404)
    assert.equal((await member('get', '/requests?startup=' + id)).items.length, 0)
  }
  await owner('post', path + '/archive', { archived: false }, 404)
  await owner('get', path + '/workspace', null, 404)
  await m('get', conn + '/messages', null, 404)
  assert.equal(
    (await db.one('select status from meetings where connection_id=$1', [req.id])).status,
    'cancelled'
  )
  await a('patch', admin, act('restore'))
  assert.ok((await owner('get', path)).archived)
  await viewer('get', path, null, 404)
  await owner('post', path + '/archive', { archived: false })
  assert.ok(!(await owner('get', path)).funding)
  await m('get', conn + '/messages', null, 403)
  const account = '/admin/accounts/' + owner.id
  await a('patch', '/admin/accounts/' + a.id, act('suspend'), 404)
  await a('patch', account, act('suspend'))
  await owner('get', '/me', null, 401)
  await viewer('get', path, null, 404)
  assert.equal(
    (await a('get', '/admin/accounts?view=suspended&q=companymod')).items[0].id,
    owner.id
  )
  await a('patch', account, act('reinstate'))
  await owner('get', '/me', null, 401)
  await viewer('get', path)
  assert.equal(
    (await a('get', '/admin')).audit.filter((e) => e.reason === 'Moderation test').length,
    6
  )
})

test('Notification pages, counts and read actions stay private and preserve new arrivals', async () => {
  const owner = await person('noticeowner')
  const other = await person('noticeother')
  const feed = '/notifications/feed'
  await user()('get', feed, null, 401)
  assert.deepEqual(await owner('get', feed), { items: [], unread: 0, latest: null, more: false })
  await db.rows(
    `insert into notifications(recipient_id,body,path,seen)
     select $1,'Update ' || n,'/requests', n=63 from generate_series(1,64) n`,
    [owner.id]
  )
  const first = await owner('get', feed + '?limit=5')
  assert.equal(first.items.length, 5)
  assert.equal(first.items[0].body, 'Update 64')
  assert.equal(first.unread, 63)
  assert.equal(first.more, true)
  assert.equal(first.latest, first.items[0].id)
  const read = '/notifications/' + first.latest + '/read'
  await other('post', read, {}, 404)
  await other('post', '/notifications/read', {})
  assert.equal((await owner('get', feed)).unread, 63)
  await owner('post', read)
  await owner('post', read)
  const unread = await owner('get', feed + '?filter=unread')
  assert.equal(unread.unread, 62)
  assert.equal(unread.items[0].body, 'Update 62')
  assert.equal(
    unread.items.every((n) => !n.seen),
    true
  )
  await db.rows(
    "insert into notifications(recipient_id,body,path) values($1,'New arrival','/schedule')",
    [owner.id]
  )
  const second = await owner('get', feed + '?before=' + first.items.at(-1).id)
  assert.equal(second.items.length, 20)
  assert.equal(second.items[0].body, 'Update 59')
  await owner('post', '/notifications/read', { through: first.latest })
  const remaining = await owner('get', feed + '?filter=unread')
  assert.deepEqual(
    remaining.items.map((n) => n.body),
    ['New arrival']
  )
  assert.equal(remaining.more, false)
  assert.equal((await other('get', feed)).items.length, 0)
  await owner('post', '/notifications/read')
  assert.equal((await owner('get', feed)).unread, 0)
  for (const bad of ['limit=31', 'filter=other', 'before=-1'])
    await owner('get', feed + '?' + bad, null, 400)
})
test('Companies publish paid jobs without a pitch, startup tools or unintended workspace access', async () => {
  const owner = await person('employer')
  const member = await person('jobcandidate')
  const mentor = await person('companymentor', 'mentor')
  const info = {
    name: 'Valley Design',
    city: 'Lalitpur',
    category: 'Software',
    summary: 'Product design studio.',
  }
  await mentor('post', '/companies', info, 403)
  await owner('post', '/companies', { ...info, solution: 'This is a job listing' }, 400)
  await owner('post', '/companies', { ...info, name: '   ' }, 400)
  const { id } = await owner('post', '/companies', info)
  const route = '/companies/' + id,
    venture = '/startups/' + id
  const work = await owner('get', '/my-work')
  assert.equal((await owner('get', '/companies'))[0].id, id)
  assert.deepEqual(await member('get', '/companies'), [])
  assert.equal(work.teams.length, 0)
  assert.equal((await owner('get', '/startups?mine=yes')).length, 0)
  assert.equal((await member('get', '/startups?owner=' + owner.id)).length, 0)
  await owner('get', venture, undefined, 404)
  await owner('patch', venture, project, 404)
  await owner('post', venture + '/archive', { archived: true }, 404)
  await owner('get', venture + '/workspace', null, 404)
  await member('patch', route, info, 404)
  await owner('patch', route, { ...info, city: 'Kathmandu' })
  assert.equal((await member('get', route)).city, 'Kathmandu')
  await member('post', '/connections', { kind: 'access', startup: id, note: 'No pitch' }, 400)
  const job = {
    title: 'UX researcher',
    description: 'Lead interviews',
    terms: 'NPR 60,000 per month',
    location: 'Remote',
    hours: 40,
  }
  await owner('post', route + '/jobs', { ...job, pay: 'Equity only' }, 400)
  await owner(
    'post',
    venture + '/openings',
    { ...job, pay: 'Equity only', kind: 'Co-founder' },
    404
  )
  await member('post', route + '/jobs', job, 403)
  const jobId = (await owner('post', route + '/jobs', job)).id
  const [item] = await member('get', '/openings?show=paid&one=' + jobId)
  assert.equal(item.is_company, true)
  assert.equal(item.pay, 'Paid')
  assert.equal(item.kind, 'Employee')
  assert.equal((await member('get', '/openings?show=startup&one=' + jobId)).length, 0)
  await member('post', '/saved', { kind: 'opening', target: jobId, on: true })
  const { id: c } = await member('post', '/connections', {
    kind: 'application',
    startup: id,
    opening: jobId,
    note: 'Research portfolio',
  })
  const path = '/connections/' + c
  await owner('patch', path, { status: 'shortlisted' })
  assert.equal((await owner('get', '/requests?startup=' + id)).items[0].is_company, true)
  await owner('patch', path, { status: 'accepted' })
  await member('post', path + '/messages', { body: 'Happy to interview.' })
  assert.equal((await member('get', route)).jobs[0].applied, true)
  assert.equal((await member('get', '/my-work')).teams.length, 0)
  assert.equal(
    (await db.one('select count(*)::int n from memberships where startup_id=$1', [id])).n,
    0
  )
  await owner('patch', '/openings/' + jobId, { open: false })
  assert.equal((await member('get', route)).jobs.length, 0)
  await owner('post', route + '/archive', { archived: true })
  await member('get', route, null, 404)
  await owner('post', route + '/jobs', job, 409)
  await owner('post', route + '/archive', { archived: false })
  assert.equal((await owner('get', route)).jobs[0].open, false)
})

test('Views distinguish company managers from startup owners and exclude self visits', async () => {
  const company = await person('companyviews')
  const visitor = await person('ventureviews')
  const profile = await person('profileviews')
  const { id } = await company('post', '/companies', {
    name: 'City School',
    city: 'Pokhara',
    summary: 'School',
  })
  const v = await visitor('post', '/startups', project)
  for (const actor of [visitor, company]) {
    await actor('post', '/visits', { kind: 'profile', target: profile.id })
    await actor('post', '/visits', { kind: 'company', target: id })
  }
  await visitor('post', '/visits', { kind: 'startup', target: id }, 404)
  assert.deepEqual(
    (await profile('get', '/views/summary')).rows.map((row) => row.viewer_role).sort(),
    ['founder', 'general']
  )
  const received = await company('get', '/views/summary')
  assert.deepEqual(received.visitors, [{ kind: 'company', target: id, monthly: 1, weekly: 1 }])
  assert.equal(received.rows[0].viewer_role, 'founder')
  await visitor('post', '/startups/' + v.id + '/archive', { archived: true })
  assert.equal((await company('get', '/views/summary')).rows[0].viewer_role, 'general')
})

test('Staff can find a company, close jobs and return a removed listing to a private archive', async () => {
  const staff = await person('hiringstaff'),
    owner = await person('staffemployer'),
    visitor = await person('staffcandidate')
  await db.rows("update profiles set role='admin' where id=$1", [staff.id])
  const { id } = await owner('post', '/companies', {
    name: 'DesignWorkshop',
    city: 'Biratnagar',
    summary: 'A design studio.',
  })
  const page = '/companies/' + id,
    admin = '/admin/startups/' + id
  await owner('post', page + '/jobs', {
    title: 'Designer',
    terms: 'NPR 60,000 monthly',
    description: 'Design team lead',
    location: 'Remote',
    hours: 40,
  })
  const act = (action) => staff('patch', admin, { action, reason: 'Checking the company listing.' })
  const rows = await staff('get', '/admin/startups?view=company&q=DesignWorkshop')
  assert.equal(rows.items[0].id, id)
  assert.equal(rows.items[0].is_company, true)
  assert.equal(
    (await staff('get', '/admin/startups?view=startup&q=DesignWorkshop')).items.length,
    0
  )
  await act('closeRoles')
  assert.equal((await visitor('get', page)).jobs.length, 0)
  await act('remove')
  await visitor('get', page, null, 404)
  await owner('get', page, null, 404)
  await owner('post', page + '/archive', { archived: false }, 404)
  await act('restore')
  assert.equal((await owner('get', page)).archived, true)
  await visitor('get', page, null, 404)
})
