import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  ArchiveRestore,
  ArrowRight,
  Ban,
  BriefcaseBusiness,
  ChevronRight,
  EyeOff,
  MoreHorizontal,
  Search,
  ShieldCheck,
  Trash2,
  UserRoundCheck,
  X,
} from 'lucide-react'
import { Emblem } from './parts'
import { Avatar, Heading, Modal, Result, roles, useData, useApp } from './ui'

const tools = {
  remove: [
    Trash2,
    'Delete startup',
    'Hide the startup and its updates, close all roles and project conversations, cancel meetings and revoke file access. The team and records are retained. Only staff can return it to the founder’s archive.',
  ],
  restore: [
    ArchiveRestore,
    'Return to archive',
    'The founder can review and restore this startup from My startups. The listing, roles, funding, conversations and file permissions stay closed.',
  ],
  unlist: [
    EyeOff,
    'Remove from homepage',
    'Remove its public homepage feature. Eligible members can still see the startup.',
  ],
  closeRoles: [
    BriefcaseBusiness,
    'Close open roles',
    'Close all open roles and the pending applications and invitations for this startup. The existing team is unchanged.',
  ],
  suspend: [
    Ban,
    'Suspend account',
    'Sign this member out on all devices and hide their profile and posts. Their data is retained until you decide whether to reinstate them.',
  ],
  reinstate: [
    UserRoundCheck,
    'Reinstate account',
    'Allow the member to sign in again. Existing verification and visibility rules still apply.',
  ],
}
const startupViews = {
  all: 'All listings',
  startup: 'Startups',
  company: 'Companies',
  listed: 'Active',
  homepage: 'Homepage',
  archived: 'Archived',
  removed: 'Removed',
}
const accountViews = {
  all: 'All accounts',
  general: 'General users',
  mentor: 'Mentors',
  investor: 'Investors',
  suspended: 'Suspended',
}
const status = (r, company) =>
  company
    ? r.removed_at
      ? 'Removed'
      : r.archived
        ? 'Archived'
        : r.showcase
          ? 'Homepage'
          : 'Active'
    : r.suspended
      ? 'Suspended'
      : !r.verified_at
        ? 'Unconfirmed'
        : r.status === 'approved' && (!r.expires_at || new Date(r.expires_at) > new Date())
          ? 'Approved'
          : r.status === 'approved'
            ? 'Expired'
            : r.status === 'new'
              ? 'Member'
              : r.status
function Manage({ r, company, close }) {
  const { run } = useApp()
  const [action, pick] = useState('')
  const [reason, note] = useState('')
  const [busy, setBusy] = useState(false)
  const actions = company
    ? r.removed_at
      ? ['restore']
      : [r.showcase && 'unlist', !r.archived && r.roles > 0 && 'closeRoles', 'remove'].filter(
          Boolean
        )
    : [r.suspended ? 'reinstate' : 'suspend']
  const options = r.is_company
    ? {
        remove: [
          Trash2,
          'Delete company',
          'Hide this company, close its jobs and hiring conversations and cancel upcoming meetings. Staff can return it to the company archive.',
        ],
        restore: [
          ArchiveRestore,
          'Return to archive',
          'The employer can restore this listing from My companies. Closed jobs stay closed.',
        ],
        closeRoles: [
          BriefcaseBusiness,
          'Close open jobs',
          'Close all open jobs and pending applications. Existing conversations stay open.',
        ],
      }
    : tools
  const [Icon, label, description] = options[action] || []
  const destructive = action === 'remove' || action === 'suspend'
  async function submit(e) {
    e.preventDefault()
    if (busy || !reason.trim()) return
    setBusy(true)
    await run(
      '/admin/' + (company ? 'startups' : 'accounts') + '/' + r.id,
      'patch',
      { action, reason: reason.trim() },
      company ? (r.is_company ? 'Company updated' : 'Startup updated') : 'Account updated',
      close
    )
    setBusy(false)
  }
  return (
    <Modal
      title={
        label || (company ? (r.is_company ? 'Manage company' : 'Manage startup') : 'Manage account')
      }
      close={close}
    >
      <div className="staffSelected">
        {company ? <Emblem s={r} source="admin/startups" size={48} /> : <Avatar p={r} />}
        <div>
          <b>{r.name}</b>
          <small>
            {company
              ? (r.is_company ? 'Employer · ' : 'Founder · ') + r.founder
              : roles[r.role] + ' · ' + (r.email || r.phone)}
          </small>
        </div>
      </div>
      {action ? (
        <form className="stack staffDecision" onSubmit={submit}>
          <p className={destructive ? 'warnStaff' : 'notice'}>{description}</p>
          <label>
            {company
              ? r.is_company
                ? 'Reason shared with the employer'
                : 'Reason shared with the founder'
              : 'Reason for the staff log'}
            <textarea
              rows={3}
              maxLength={400}
              required
              value={reason}
              onChange={(e) => note(e.target.value)}
              placeholder="Explain why you are taking this action."
            />
          </label>
          <small>The activity log records your account, the action and the reason.</small>
          <div className="row between">
            <button
              disabled={busy}
              type="button"
              onClick={() => {
                pick('')
                note('')
              }}
            >
              Back
            </button>
            <button
              type="submit"
              disabled={busy || !reason.trim()}
              className={destructive ? 'staffDanger' : 'primary'}
            >
              <Icon />
              {busy ? 'Saving…' : label}
            </button>
          </div>
        </form>
      ) : (
        <>
          {company ? (
            <>
              <div className="staffStats">
                {[
                  [r.members, 'Teammates'],
                  [r.roles, 'Open roles'],
                  [r.connections, 'Requests & chats'],
                ].map(([total, text]) => (
                  <div key={text}>
                    <b>{total}</b>
                    <small>{text}</small>
                  </div>
                ))}
              </div>
              <div className="staffSummary">
                <small>
                  {r.category} · {r.is_company ? 'Company' : r.stage} ·{' '}
                  {r.visibility === 'invite' ? 'invite only' : r.visibility}
                </small>
                <p>{r.summary}</p>
              </div>
            </>
          ) : (
            !r.suspended && (
              <Link className="staffTool" to={'/admin/reviews?profile=' + r.id}>
                <ShieldCheck />
                Review verification <ArrowRight />
              </Link>
            )
          )}
          <div className="staffTools">
            {actions.map((k) => {
              const [Tool, name] = options[k]
              return (
                <button
                  key={k}
                  className={'staffTool ' + (k === 'remove' || k === 'suspend' ? 'negative' : '')}
                  onClick={() => pick(k)}
                >
                  <Tool />
                  {name}
                  <ChevronRight />
                </button>
              )
            })}
          </div>
        </>
      )}
    </Modal>
  )
}
export function Records({ company = false }) {
  const [term, setTerm] = useState(''),
    [query, search] = useState(''),
    [offset, page] = useState(0),
    [view, choose] = useState('all'),
    [selected, show] = useState(null)
  useEffect(() => {
    const id = setTimeout(() => {
      search(term.trim())
      page(0)
    }, 200)
    return () => clearTimeout(id)
  }, [term])
  const rows = useData(
    '/admin/' +
      (company ? 'startups' : 'accounts') +
      '?' +
      new URLSearchParams({ q: query, view, limit: 25, offset })
  )
  const views = company ? startupViews : accountViews
  return (
    <>
      <Heading
        title={company ? 'Business listings' : 'Accounts'}
        sub={
          company
            ? 'Manage startups, companies and recruitment.'
            : 'Manage member access and review verification status.'
        }
      />
      <section className="card staffRecords">
        <div className="staffToolbar">
          <label>
            <Search />
            <input
              aria-label="Search records"
              type="search"
              maxLength={100}
              placeholder={
                company ? 'Search listings or owners' : 'Search names, emails or phone numbers'
              }
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter records"
            value={view}
            onChange={(e) => {
              choose(e.target.value)
              page(0)
            }}
          >
            {Object.entries(views).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </div>
        <Result state={rows}>
          {({ items, more }) => (
            <>
              {items.map((r) => {
                const text = status(r, company)
                return (
                  <div key={r.id} className="staffRow">
                    {company ? (
                      <Emblem s={r} size={46} source="admin/startups" />
                    ) : (
                      <Avatar p={r} />
                    )}
                    <div className="staffName">
                      <b>{r.name}</b>
                      <small>
                        {company
                          ? [r.is_company ? 'Company' : 'Startup', r.founder, r.category, r.city]
                              .filter(Boolean)
                              .join(' · ')
                          : [roles[r.role], r.email || r.phone].join(' · ')}
                      </small>
                    </div>
                    <span className={'staffState state-' + text.toLowerCase()}>{text}</span>
                    <button aria-label={'Manage ' + r.name} onClick={() => show(r)}>
                      <span>Manage</span>
                      <MoreHorizontal />
                    </button>
                  </div>
                )
              })}
              {!items.length && (
                <div className="empty">
                  No matching records.{' '}
                  {term && (
                    <button onClick={() => setTerm('')}>
                      <X />
                      Clear search
                    </button>
                  )}
                </div>
              )}
              {(!!offset || more) && (
                <footer className="row between">
                  <button disabled={!offset} onClick={() => page(offset - 25)}>
                    Previous
                  </button>
                  <small>Page {offset / 25 + 1}</small>
                  <button disabled={!more} onClick={() => page(offset + 25)}>
                    Next
                  </button>
                </footer>
              )}
            </>
          )}
        </Result>
      </section>
      {selected && <Manage r={selected} company={company} close={() => show(null)} />}
    </>
  )
}
