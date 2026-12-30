import { env, tx, prod, pool } from '../server/db.js'
import { hashPassword } from '../server/auth.js'
import { readFile } from 'node:fs/promises'
import { storeImage } from '../server/storage.js'
const url = new URL(env.DATABASE_URL)
if (
  prod ||
  !['127.0.0.1', 'localhost'].includes(url.hostname) ||
  !url.pathname.endsWith('_test') ||
  !/^browser_[a-f0-9]{20}$/.test(env.NX_UI_SCHEMA || '') ||
  env.PGOPTIONS !== '-c search_path=' + env.NX_UI_SCHEMA ||
  !env.NX_UI_PASSWORD
) {
  throw Error('Browser fixtures require an isolated local test schema.')
}
const demo = [
  [
    'mira',
    'Mira Rai',
    'general',
    'Product designer',
    'Kathmandu',
    ['Product design', 'Figma', 'User research'],
    ['Health & fitness', 'Agriculture'],
    'Designed a mobile ordering flow',
    'User experience design',
  ],
  [
    'asha',
    'Asha Karki',
    'general',
    'Agriculture entrepreneur',
    'Chitwan',
    ['Market research', 'Field testing', 'Operations'],
    ['Agriculture', 'Commerce'],
    'Launched a farm-to-market pilot',
    'Agribusiness management',
  ],
  [
    'anil',
    'Anil Lama',
    'general',
    'Software engineer',
    'Lalitpur',
    ['React', 'Node.js', 'PostgreSQL'],
    ['Agriculture', 'Software', 'Health & fitness'],
    'Built an offline checkout',
    'Cloud development',
  ],
  [
    'mentor',
    'Saraswati Shah',
    'mentor',
    'Founder and product mentor',
    'Kathmandu',
    ['Validation', 'Market research', 'Sales'],
    ['Agriculture', 'Health & fitness'],
    'Led a founder workshop series',
    'Startup mentoring',
  ],
  [
    'investor',
    'Niraj Gurung',
    'investor',
    'Angel investor',
    'Pokhara',
    ['Market analysis', 'Pitch feedback'],
    ['Agriculture', 'Health & fitness'],
    'Hosted founder pitch reviews',
    'Early-stage investing',
  ],
  ['verifyme', 'Test Applicant', 'general', 'Test', 'Pokhara', [], []],
  ['applicant', 'Applicant', 'mentor', 'Test', 'Pokhara', [], []],
  ['admin', 'Demo Administrator', 'admin', 'Staff', 'Kathmandu', [], []],
]
try {
  const hash = await hashPassword(env.NX_UI_PASSWORD)
  await tx(async (q) => {
    const ctx = await q.one('select current_schema() as name, current_database() as db')
    if (ctx.name !== env.NX_UI_SCHEMA || !ctx.db.endsWith('_test'))
      throw Error('Test schema unavailable')
    const people = {}
    for (const [slug, name, role, heading, city, skills, interests, a, c] of demo) {
      const account = await q.one(
        'insert into accounts(email,password_hash,verified_at) values($1,$2,now()) on conflict do nothing returning id',
        [slug + '@example.test', hash]
      )
      if (!account) {
        const existing = await q.one(
          `select p.id from profiles p join accounts a on a.id=p.account_id where a.email=$1 and p.role=$2`,
          [slug + '@example.test', role]
        )
        if (!existing) throw Error('Unexpected existing demo address')
        people[slug] = existing.id
        continue
      }
      const entry = (title) =>
        JSON.stringify(
          title
            ? [
                {
                  title,
                  year: 2025,
                  org: 'Valley Learning Lab',
                  description: 'Fictional example for local testing.',
                  url: '',
                },
              ]
            : []
        )
      const p = await q.one(
        `insert into profiles(account_id,name,role,heading,city,skills,interests,achievements,certificates,status,bio,hours) values($1,$2,$3,$4,$5,$6,$7,$8,$9,'approved',$10,12) returning id`,
        [
          account.id,
          name,
          role,
          heading,
          city,
          skills,
          interests,
          entry(a),
          entry(c),
          slug === 'asha'
            ? 'I work with growers in Chitwan to make farm sales easier for farmers and restaurant owners.'
            : 'I help small teams test ideas and build products across Nepal.',
        ]
      )
      if (['applicant', 'verifyme'].includes(slug))
        await q.rows("update profiles set status='new' where id=$1", [p.id])
      people[slug] = p.id
    }
    // Only in this isolated browser schema, cover multiple days and a second page.
    await q.rows(
      `insert into notifications(recipient_id,body,path,seen,created_at)
       select $1,'Schedule update ' || n,'/schedule',true,now() - (25-n)*interval '1 day'
       from generate_series(1,16) n`,
      [people.anil]
    )
    await q.rows(
      `insert into notifications(recipient_id,body,path,seen,created_at) values
       ($1,'Meeting confirmed','/schedule',true,now() - interval '3 days'),
       ($1,'A document was shared with you.','/messages',false,now() - interval '1 day'),
       ($1,'Verification approved','/profile',true,now() - interval '1 day'),
       ($1,'New assignment at Sajilo Fit','/workspace',true,now() - interval '4 hours'),
       ($1,'Mira Rai · Team request for Sajilo Fit','/requests',false,now() - interval '2 hours'),
       ($1,'Message from Asha Karki','/messages',false,now() - interval '24 minutes'),
       ($1,'Meeting proposed for KrishiLink','/schedule',false,now())`,
      [people.anil]
    )
    for (const [slug, name, cat, city, summary, title, terms] of [
      [
        'asha',
        'KrishiLink',
        'Agriculture',
        'Chitwan',
        'A direct route from small farms to local restaurants.',
        'Frontend developer',
        'NPR 42,000 for the project',
      ],
      [
        'mira',
        'Sajilo Fit',
        'Health & fitness',
        'Kathmandu',
        'One membership for independent fitness studios.',
        'Partnerships lead',
        '2% proposed equity, no salary',
      ],
    ]) {
      const owner = people[slug]
      if (await q.one('select id from startups where owner_id=$1 and name=$2', [owner, name]))
        continue
      const s = await q.one(
        `insert into startups(owner_id,name,category,city,summary,solution,stage,visibility,audience,showcase,funding,goal) values($1,$2,$3,$4,$5,$6,'Prototype','public',array['general','mentor','investor'],true,true,1500000) returning id`,
        [
          owner,
          name,
          cat,
          city,
          summary,
          slug === 'asha'
            ? 'Growers publish available produce for local buyers.'
            : 'Members check in with a QR code.',
        ]
      )
      await q.rows(
        "insert into journey(startup_id,stage,reason) values($1,'Prototype','Pilot launched')",
        [s.id]
      )
      await q.rows(
        `insert into openings(startup_id,title,kind,pay,terms,description,hours,location) values($1,$2,'Team member',$3,$4,'Work directly with the founders during the pilot.',12,'Hybrid')`,
        [s.id, title, slug === 'mira' ? 'Equity only' : 'Paid', terms]
      )
      for (const [i, task] of [
        'Interview customers',
        'Test the first workflow',
        'Launch pilot',
        'Review results',
      ].entries())
        await q.rows(
          'insert into work(startup_id,creator,title,kind,state) values($1,$2,$3,$4,$5)',
          [s.id, owner, task, 'milestone', i ? 'open' : 'done']
        )
      if (slug === 'asha') {
        const image = await storeImage({ buffer: await readFile('client/public/img/krishi.webp') })
        await q.rows(
          `insert into posts(author_id,body,kind,startup_id,image_key) values($1,$2,'Milestone',$3,$4)`,
          [
            owner,
            'Our first field test in Chitwan is a wrap! Farmers listed their harvest and received their first orders directly from local buyers.',
            s.id,
            image,
          ]
        )
      }
    }
  })
  console.log('Isolated test data ready.')
} finally {
  await pool.end()
}
