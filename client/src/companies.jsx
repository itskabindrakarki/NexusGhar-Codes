import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  ChevronLeft,
  Eye,
  Inbox,
  MapPin,
  Pencil,
  Plus,
} from 'lucide-react'
import { Action, call, Form, Heading, Modal, Result, useApp, useData } from './ui'
import { Emblem, plural } from './parts'
import { LogoUpload } from './editor'
import { Opening } from './startups'

function CompanyIdentity({ company, detail = false }) {
  const Title = detail ? 'h1' : 'h2'
  return (
    <div className="companyIdentity">
      <Emblem s={company} size={detail ? 62 : 48} />
      <div>
        <Title>{company.name}</Title>
        <small>
          <Building2 />
          {company.category}
          <MapPin />
          {company.city}
        </small>
      </div>
    </div>
  )
}
function CompanyArchive({ company }) {
  const navigate = useNavigate()
  return (
    <Action
      className="auxCompany"
      to={'/companies/' + company.id + '/archive'}
      body={{ archived: !company.archived }}
      confirm={
        company.archived
          ? 'Restore this company? Its previous jobs will stay closed.'
          : 'Archive this company? Its jobs, applications, meetings and hiring conversations will close.'
      }
      message={company.archived ? 'Company restored' : 'Company archived'}
      after={() => navigate('/companies', { replace: true })}
    >
      <Archive />
      {company.archived ? 'Restore company' : 'Archive company'}
    </Action>
  )
}

export function Companies() {
  const companies = useData('/companies')
  return (
    <div className="stack companyPage">
      <Heading title="My companies" sub="Manage your company profiles, paid jobs and applications.">
        <Link className="primary" to="/companies/new">
          <Plus />
          Add company
        </Link>
      </Heading>
      <Result
        state={companies}
        empty={
          <div className="companyEmpty">
            <Building2 />
            <h2>Hiring for an established business?</h2>
            <p>Add your company once, then use it for every job you post.</p>
          </div>
        }
      >
        {(items) =>
          items.map((company) => {
            const base = '/companies/' + company.id
            return (
              <article key={company.id} className="card pad stack">
                <div className="row between">
                  <CompanyIdentity company={company} />
                  {company.archived ? (
                    <span className="chip">Archived</span>
                  ) : (
                    <Link className="smallLink" to={base}>
                      Company page <ArrowUpRight />
                    </Link>
                  )}
                </div>
                {!company.archived ? (
                  <div className="companyActions">
                    <Link className="primary" to={base + '?post=yes'}>
                      <Plus />
                      Post a job
                    </Link>
                    <Link className="btn" to={base}>
                      <BriefcaseBusiness />
                      {plural(company.open_count, 'open job')}
                    </Link>
                    <Link className="btn" to={'/requests?type=application&startup=' + company.id}>
                      <Inbox />
                      Applications{company.applicants > 0 ? ' (' + company.applicants + ')' : ''}
                    </Link>
                    <Link className="btn" to={base + '/edit'}>
                      <Pencil />
                      Edit
                    </Link>
                  </div>
                ) : (
                  <CompanyArchive company={company} />
                )}
              </article>
            )
          })
        }
      </Result>
    </div>
  )
}

export function CompanyEditor() {
  const { id } = useParams()
  const state = useData(id ? '/companies/' + id : null)
  if (!id) return <CompanyForm />
  return (
    <Result state={state}>
      {(company) =>
        company.owner && !company.archived ? (
          <CompanyForm key={id} company={company} />
        ) : (
          <Navigate to="/companies" replace />
        )
      }
    </Result>
  )
}

function CompanyForm({ company }) {
  const { categories, run } = useApp()
  const [logo, choose] = useState()
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const posting = params.get('post') === 'yes'
  const base = company ? '/companies/' + company.id : '/companies'
  const existing =
    logo === undefined && company?.logo_version
      ? '/startups/' + company.id + '/logo?v=' + company.logo_version
      : null
  async function save(e) {
    e.preventDefault()
    if (busy) return
    const values = Object.fromEntries(new FormData(e.currentTarget))
    for (const key of ['name', 'city', 'summary']) values[key] = values[key].trim()
    if (!values.name || !values.city || !values.summary)
      return warn('Enter a company name, location and description.')
    warn('')
    let body = values
    if (logo) {
      body = new FormData()
      body.append('values', JSON.stringify(values))
      body.append('logo', logo)
    } else if (logo === null && company) values.removeLogo = true
    setBusy(true)
    const result = await run(
      base,
      company ? 'patch' : 'post',
      body,
      company ? 'Company updated' : 'Company added'
    )
    if (result)
      navigate('/companies/' + result.id + (posting ? '?post=yes' : ''), { replace: true })
    else setBusy(false)
  }
  return (
    <div className="stack companyForm">
      <Link className="smallLink" to={base}>
        <ChevronLeft />
        {company ? 'Company page' : 'My companies'}
      </Link>
      <Heading
        title={company ? 'Edit company' : 'Add company'}
        sub="Give candidates a short introduction to your business."
      />
      <form className="card pad stack" onSubmit={save}>
        <LogoUpload label="Company logo" existing={existing} file={logo} choose={choose} />
        <label>
          Company name
          <input
            required
            name="name"
            maxLength={90}
            defaultValue={company?.name}
            autoComplete="organization"
            placeholder="Registered or trading name"
          />
        </label>
        <div className="companyFields">
          <label>
            Industry
            <select name="category" required defaultValue={company?.category || 'Other'}>
              {categories.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            City or district
            <input
              required
              name="city"
              maxLength={80}
              defaultValue={company?.city}
              placeholder="Kathmandu"
            />
          </label>
        </div>
        <label>
          About the company
          <textarea
            required
            name="summary"
            rows={4}
            maxLength={900}
            defaultValue={company?.summary}
            placeholder="What does your company do? What is it like to work there?"
          />
        </label>
        <small>
          Members can see these details when they open your company page or a job listing.
        </small>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row companyFooter">
          <Link className="btn" to={base}>
            Cancel
          </Link>
          <button type="submit" disabled={busy} className="primary">
            {busy
              ? 'Saving…'
              : company
                ? 'Save changes'
                : posting
                  ? 'Add company and continue'
                  : 'Add company'}
          </button>
        </div>
      </form>
    </div>
  )
}

function JobForm({ company, close }) {
  const { run } = useApp()
  return (
    <Modal title="Post a job" close={close}>
      <div className="row companyContext">
        <Emblem s={company} />
        <div>
          <b>{company.name}</b>
          <small>Paid employment · {company.city}</small>
        </div>
      </div>
      <Form
        fields={[
          [
            'title',
            'Job title',
            'text',
            false,
            { maxLength: 100, placeholder: 'Frontend developer' },
          ],
          [
            'terms',
            'Salary or range (NPR)',
            'text',
            false,
            { maxLength: 300, placeholder: 'NPR 50,000–70,000 per month' },
          ],
          ['location', 'Location or remote', 'text', false, { maxLength: 100 }],
          ['hours', 'Hours per week', 'number', false, { min: 1, max: 80 }],
          ['description', 'Responsibilities and skills', 'area', false, { maxLength: 1200 }],
        ]}
        initial={{ location: company.city }}
        submit="Publish job"
        save={(values) =>
          run(
            '/companies/' + company.id + '/jobs',
            'post',
            { ...values, hours: +values.hours },
            'Job published',
            close
          )
        }
      />
    </Modal>
  )
}

export function CompanyPage({ state }) {
  const { id } = useParams()
  const [params, update] = useSearchParams()
  const posting = params.get('post') === 'yes'
  useEffect(() => {
    if (state.data && !state.data.owner)
      call('/visits', 'post', { kind: 'company', target: Number(id) }).catch(() => {})
  }, [id, state.data?.id])
  return (
    <Result state={state}>
      {(company) => {
        const owner = company.owner
        return (
          <div className="stack companyPage">
            <Link className="smallLink" to={owner ? '/companies' : '/opportunities'}>
              <ChevronLeft />
              {owner ? 'My companies' : 'Opportunities'}
            </Link>
            <section className="card pad stack">
              <div className="row between">
                <CompanyIdentity company={company} detail />
                {owner && !company.archived && (
                  <Link className="btn" to={'/companies/' + id + '/edit'}>
                    <Pencil />
                    Edit company
                  </Link>
                )}
              </div>
              <p className="body">{company.summary}</p>
              {owner && !company.archived && (
                <div className="companyActions">
                  <Link className="btn" to={'/requests?type=application&startup=' + id}>
                    <Inbox />
                    Applications
                  </Link>
                  <Link className="btn" to={'/views?company=' + id}>
                    <Eye />
                    Company views
                  </Link>
                  <CompanyArchive company={company} />
                </div>
              )}
            </section>
            {company.archived ? (
              <CompanyArchive company={company} />
            ) : (
              <>
                <div className="row between">
                  <h2>{owner ? 'Jobs' : 'Open jobs'}</h2>
                  {owner && (
                    <button
                      className="primary"
                      onClick={() => update({ post: 'yes' }, { replace: true })}
                    >
                      <Plus />
                      Post a job
                    </button>
                  )}
                </div>
                {company.jobs.length ? (
                  <div className="grid2">
                    {company.jobs.map((job) => (
                      <Opening key={job.id} o={job} owner={owner} />
                    ))}
                  </div>
                ) : (
                  <div className="card companyEmpty">
                    <BriefcaseBusiness />
                    <h3>{owner ? 'Ready to hire?' : 'No open jobs'}</h3>
                    <p>
                      {owner
                        ? 'Post your first paid job to reach candidates in Opportunities.'
                        : 'Check back for new openings at ' + company.name + '.'}
                    </p>
                  </div>
                )}
                {posting && owner && (
                  <JobForm company={company} close={() => update({}, { replace: true })} />
                )}
              </>
            )}
          </div>
        )
      }}
    </Result>
  )
}
