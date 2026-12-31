import { test } from 'node:test'
import assert from 'node:assert/strict'
import dotenv from 'dotenv'
import pg from 'pg'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
dotenv.config({ quiet: true })
const url = process.env.TEST_DATABASE_URL
if (
  !url ||
  !new URL(url).pathname.endsWith('_test') ||
  process.env.NODE_ENV === 'production' ||
  url === process.env.DATABASE_URL
)
  throw Error('A separate test database is required.')
const sql = async (file) => readFile('database/migrations/' + file + '.sql', 'utf8')
for (const full of [true, false])
  test(
    full
      ? 'The original sample cohort is retired without losing other accounts or startups'
      : 'An unrelated account with the same name and an incomplete set are untouched',
    async () => {
      const conn = new pg.Client({ connectionString: url })
      await conn.connect()
      try {
        const schema = 'upgrade_' + randomBytes(10).toString('hex')
        await conn.query('BEGIN')
        await conn.query(`create schema ${schema}`)
        await conn.query(`set local search_path to ${schema}`)
        await conn.query(await sql('001_core'))
        await conn.query(await sql('002_profile_photos'))
        const create = async (email, role) => {
          const result = await conn.query(
            "insert into accounts(email,password_hash,verified_at) values($1,'test only',now()) returning id",
            [email]
          )
          const { rows } = await conn.query(
            "insert into profiles(account_id,name,role,status) values($1,'Mira Rai',$2,'approved') returning id",
            [result.rows[0].id, role]
          )
          return rows[0].id
        }
        const owner = await create('myown@another.test', 'general')
        const legacy = await create('mira@example.test', 'general')
        if (full)
          for (const slug of ['asha', 'anil', 'mentor', 'investor', 'admin']) {
            await create(slug + '@example.test', ['asha', 'anil'].includes(slug) ? 'general' : slug)
          }
        for (const uid of [owner, legacy]) {
          await conn.query(
            `insert into startups(owner_id,name,category,city,summary,solution,stage,visibility,audience,showcase)
 values($1,'Sajilo Fit','Agriculture','Pokhara','summary','details','Idea','public',array['general'],true)`,
            [uid]
          )
          await conn.query("insert into posts(author_id,body,kind) values($1,'entry','Update')", [
            uid,
          ])
        }
        await conn.query(
          "insert into sessions(id,profile_id,refresh_hash,expires_at) values(gen_random_uuid(),$1,'test',now()+interval '1 hour')",
          [legacy]
        )
        await conn.query(await sql('003_real_accounts'))
        const count = async (query) => (await conn.query(query)).rowCount
        assert.equal(await count('select * from active_profiles'), full ? 1 : 2)
        assert.equal(
          await count('select * from startups where not archived and showcase'),
          full ? 1 : 2
        )
        assert.equal(
          await count('select * from posts p join directory d on d.id=p.author_id'),
          full ? 1 : 2
        )
        assert.equal(await count('select * from sessions where revoked_at is null'), full ? 0 : 1)
        assert.equal(
          await count("select * from accounts where not suspended and email='myown@another.test'"),
          1
        )
        assert.equal(await count('select * from posts'), 2)
      } finally {
        await conn.query('ROLLBACK')
        await conn.end()
      }
    }
  )

test('Upgrade separates existing profiles, retains activity and revokes only moved sessions', async () => {
  const conn = new pg.Client({ connectionString: url })
  await conn.connect()
  try {
    const schema = 'upgrade_' + randomBytes(10).toString('hex')
    await conn.query('BEGIN')
    await conn.query('create schema ' + schema)
    await conn.query('set local search_path to ' + schema)
    for (const file of [
      '001_core',
      '002_profile_photos',
      '003_real_accounts',
      '004_profile_details',
      '005_workspace_resources',
    ])
      await conn.query(await sql(file))
    const {
      rows: [account],
    } = await conn.query(
      "insert into accounts(email,password_hash,verified_at) values('multiple@example.test','test only',now()) returning id"
    )
    const { rows: profiles } = await conn.query(
      `insert into profiles(account_id,name,role,status) values
    ($1,'First','general','approved'),($1,'Second','mentor','approved'),($1,'Third','investor','pending') returning id`,
      [account.id]
    )
    await conn.query("insert into posts(author_id,body,kind) values($1,'Retain me','Update')", [
      profiles[1].id,
    ])
    await conn.query(
      "insert into sessions(id,profile_id,refresh_hash,expires_at) select gen_random_uuid(),id,'test'||id,now()+interval '1 hour' from profiles"
    )
    await conn.query(await sql('006_member_accounts'))
    const { rows: members } = await conn.query(
      'select p.id,p.status,p.account_id,a.legacy_owner,a.suspended,a.email,s.revoked_at from profiles p join accounts a on a.id=p.account_id join sessions s on s.profile_id=p.id order by p.id'
    )
    assert.equal(members.length, 3)
    assert.equal(members[0].account_id, account.id)
    assert.equal(members[0].email, 'multiple@example.test')
    assert.equal(members[0].revoked_at, null)
    assert.equal(new Set(members.map((m) => m.account_id)).size, 3)
    for (const held of members.slice(1)) {
      assert.equal(held.legacy_owner, account.id)
      assert.equal(held.email, null)
      assert.ok(held.suspended && held.revoked_at)
    }
    assert.equal(members[1].status, 'approved')
    assert.equal(members[2].status, 'rejected')
    assert.equal(
      (await conn.query('select author_id from posts')).rows[0].author_id,
      profiles[1].id
    )
    assert.equal((await conn.query('select id from directory')).rowCount, 1)
    await conn.query(
      `insert into startups (owner_id,name,category,city,summary,solution,stage,visibility,audience)
       values ($1,'Before upgrade','Other','Lalitpur','Earlier summary','Earlier solution','Idea','private','{general}')`,
      [profiles[0].id]
    )
    await conn.query('insert into startup_drafts(owner_id,draft) values ($1,$2)', [
      profiles[0].id,
      { name: 'Still a draft' },
    ])
    await conn.query(await sql('007_startup_brand_and_moderation'))
    await conn.query(await sql('008_company_listings'))
    const {
      rows: [previous],
    } = await conn.query(
      'select summary, solution, problem, is_company, removed_at, draft, logo from startups join startup_drafts using (owner_id)'
    )
    assert.deepEqual(previous, {
      is_company: false,
      summary: 'Earlier summary',
      solution: 'Earlier solution',
      problem: '',
      removed_at: null,
      draft: { name: 'Still a draft' },
      logo: null,
    })
    await assert.rejects(
      conn.query("insert into profiles(account_id,name,role) values($1,'Duplicate','mentor')", [
        account.id,
      ]),
      { code: '23505' }
    )
  } finally {
    await conn.query('ROLLBACK')
    await conn.end()
  }
})
