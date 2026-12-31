import { z } from 'zod'
import { audit, found, need, text } from './core.js'
import { listing, limit } from './access.js'
import { withLogo, saveLogo } from './branding.js'
import { endSharing } from './startups.js'

const fields = {
  name: text(90),
  category: text(70).default('Other'),
  city: text(80),
  summary: text(900),
  removeLogo: z.boolean().optional(),
}

async function company(q, owner = false) {
  const s = await listing(q, q.id, owner ? 'owner' : 'read')
  need(s.is_company, 404, 'Company unavailable.')
  return s
}

async function saveCompany(q) {
  const { name, category, city, summary } = q.b
  found(await q.one('select name from categories where name=$1', [category]))
  const args = [q.uid, name, category, city, summary]
  let result
  if (q.id) {
    result = found(
      await q.one(
        `update startups set name=$2, category=$3, city=$4, summary=$5
       where owner_id=$1 and id=$6 and is_company and not archived returning id`,
        [...args, q.id]
      )
    )
  } else {
    await limit(q, 'company')
    result = await q.one(
      `insert into startups(owner_id,name,category,city,summary,is_company,stage,solution,visibility,audience)
       values($1,$2,$3,$4,$5,true,'','','public',array['general','mentor']) returning id`,
      args
    )
  }
  await saveLogo(q, result.id)
  await audit(q, q.uid, q.id ? 'company.edit' : 'company.create', result.id)
  return result
}

export function companyRoutes(r) {
  r('get', '/companies', 'general', null, (q) =>
    q.rows(
      `select s.id,s.name,s.category,s.city,s.archived,s.summary,s.is_company,
      (select version from startup_logos where startup_id=s.id) logo_version,
      (select count(*)::int from openings o where o.startup_id=s.id and o.open) open_count,
      (select count(*)::int from connections c where c.startup_id=s.id and c.status in ('pending','shortlisted')) applicants
      from startups s where s.owner_id=$1 and s.is_company and s.removed_at is null
      order by s.archived,s.id desc`,
      [q.uid]
    )
  )
  r('post', '/companies', 'general', fields, saveCompany, [withLogo])
  r('patch', '/companies/:id', 'general', fields, saveCompany, [withLogo])
  r('get', '/companies/:id', 'member', null, async (q) => {
    const s = await company(q)
    const owner = s.owner_id === q.uid
    const jobs = await q.rows(
      `select o.*,true as is_company,
       exists(select from connections c where c.opening_id=o.id and c.sender_id=$3
         and c.status in ('pending','shortlisted','accepted')) as applied
       from openings o where o.startup_id=$1 and (o.open or $2) order by o.id desc`,
      [s.id, owner, q.uid]
    )
    return {
      id: s.id,
      is_company: true,
      name: s.name,
      category: s.category,
      city: s.city,
      summary: s.summary,
      logo_version: s.logo_version,
      archived: s.archived,
      owner,
      jobs,
    }
  })
  r(
    'post',
    '/companies/:id/jobs',
    'general',
    {
      title: text(100),
      terms: text(300),
      description: text(1200),
      location: text(100),
      hours: z.number().int().min(1).max(80),
    },
    async (q) => {
      const s = await company(q, true)
      need(!s.archived, 409, 'Restore the company before posting a job.')
      const b = q.b
      return q.one(
        `insert into openings(startup_id,title,kind,pay,terms,description,location,hours)
       values($1,$2,'Employee','Paid',$3,$4,$5,$6) returning id`,
        [s.id, b.title, b.terms, b.description, b.location, b.hours]
      )
    }
  )
  r('post', '/companies/:id/archive', 'general', { archived: z.boolean() }, async (q) => {
    if (!q.b.archived) await limit(q, 'company')
    found(
      await q.one(
        `update startups set archived=$1 where id=$2 and owner_id=$3 and is_company
       and removed_at is null and archived<>$1 returning id`,
        [q.b.archived, q.id, q.uid]
      )
    )
    if (q.b.archived) {
      await q.rows('update openings set open=false where startup_id=$1', [q.id])
      await endSharing(q, q.id, true)
      await q.rows(
        `update meetings set status='cancelled' where status in ('proposed','confirmed')
        and connection_id in (select id from connections where startup_id=$1)`,
        [q.id]
      )
    }
    await audit(q, q.uid, q.b.archived ? 'company.archive' : 'company.restore', q.id)
  })
}
