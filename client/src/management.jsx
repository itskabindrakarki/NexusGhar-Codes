import React, { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { useApp, useData, Result, Action, Save, Heading, Modal, Form, Name, fmt, npr } from './ui'
import { StartupTile } from './startups'
import { Post } from './social'
import { AccountCharts } from './ViewChart'
import { Emblem, Metrics, Panel, Quiet, Line, longDate, shortDate, dateInNepal } from './parts'
import { Users, Rocket, ShieldCheck, Flag, History, Search } from 'lucide-react'
import { Avatar, roles, SecureImage } from './ui'

function IdentityReview({ id }) {
  const [open, set] = useState(false)
  const path = '/admin/profiles/' + id
  const rows = useData(open ? path + '/identity' : null)
  const names = {
    portrait: 'Passport-size photo',
    citizenship: 'Citizenship certificate',
    license: 'Driving licence',
    passport: 'Passport',
  }
  return (
    <div className="stack">
      <button className="paleBtn" onClick={() => set(!open)}>
        <ShieldCheck />
        {open ? 'Hide private documents' : 'Review private documents'}
      </button>
      {open && (
        <Result state={rows} empty="No current photos. Ask the applicant to resubmit.">
          {(list) => (
            <>
              <small>
                Private · access is logged. Do not copy, share or save these images. Expires{' '}
                {fmt(list[0].expires_at)}.
              </small>
              {list.map((item) => (
                <figure className="idProof" key={item.kind}>
                  <figcaption>{names[item.kind]}</figcaption>
                  <SecureImage src={path + '/proof?kind=' + item.kind} alt={names[item.kind]} />
                </figure>
              ))}
            </>
          )}
        </Result>
      )}
    </div>
  )
}
function ReviewLine({ u }) {
  return (
    <Line
      title={u.name}
      sub={roles[u.role] + ' · ' + shortDate(dateInNepal(u.created_at))}
      icon={<Avatar p={{ id: u.id, name: u.name }} />}
      after={
        <>
          <span className="chip pending">Pending</span>
          <Link className="paleBtn" to={'/admin/reviews?profile=' + u.id}>
            Review
          </Link>
        </>
      }
    />
  )
}
function Audit({ rows }) {
  return (
    <>
      {rows.map((a) => (
        <Line
          key={a.id}
          icon={
            <span className="metricIcon color0">
              <History />
            </span>
          }
          title={a.name + ' · ' + a.action.replaceAll(/[._]/g, ' ')}
          sub={fmt(a.created_at) + ' · ' + a.subject}
        />
      ))}
      {!rows.length && <Quiet>Account and moderation decisions will appear here.</Quiet>}
    </>
  )
}
function Overview({ counts, registrations, audit, users }) {
  const pending = users.filter((u) => u.status === 'pending')
  return (
    <>
      <Heading title="Platform overview" sub={longDate() + ' · Kathmandu, Nepal'}>
        <Link className="primary" to="/admin/reviews">
          <ShieldCheck /> Review queue
        </Link>
      </Heading>
      <Metrics
        rows={[
          ['Total accounts', counts.accounts, '/admin/accounts', Users],
          ['Listed startups', counts.startups, '/admin/startups', Rocket],
          ['Pending reviews', counts.pending, '/admin/reviews', ShieldCheck],
          ['Open reports', counts.reports, '/admin/reports', Flag],
        ]}
      />
      <div className="adminGrid">
        <AccountCharts registrations={registrations} />
        <Panel title="Verification queue" to="/admin/reviews">
          {pending.length ? (
            pending.slice(0, 4).map((u) => <ReviewLine key={u.id} u={u} />)
          ) : (
            <Quiet>No pending reviews.</Quiet>
          )}
        </Panel>
        <Panel title="Recent activity" to="/admin/log">
          <Audit rows={audit.slice(0, 4)} />
        </Panel>
      </div>
    </>
  )
}
function Records({ companies, users }) {
  const [text, search] = useState(''),
    [filter, choose] = useState('')
  const all = companies || users
  const list = all.filter(
    (r) =>
      (!filter || (companies ? r.visibility : r.role) === filter) &&
      [r.name, r.founder, r.city, r.category, r.email, r.phone, r.status, r.stage]
        .join(' ')
        .toLowerCase()
        .includes(text.toLowerCase().trim())
  )
  return (
    <>
      <Heading
        title={companies ? 'Startups' : 'Accounts'}
        sub={
          companies
            ? 'Active startup listings, including restricted pages.'
            : 'One row per profile. The overview counts each verified account once.'
        }
      />
      <section className="card panel records">
        <div className="panelTop">
          <Search />
          <input
            type="search"
            aria-label="Search records"
            placeholder={
              companies ? 'Search startups or founders' : 'Search names, emails or phone numbers'
            }
            value={text}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Filter records"
            value={filter}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">{companies ? 'All visibility' : 'All roles'}</option>
            {(companies ? ['public', 'private', 'invite'] : ['general', 'mentor', 'investor']).map(
              (k) => (
                <option key={k} value={k}>
                  {roles[k] || k}
                </option>
              )
            )}
          </select>
        </div>
        {list.map((r) =>
          companies ? (
            <Line
              key={r.id}
              icon={<Emblem s={r} />}
              title={r.name}
              sub={[r.founder, r.city, r.category, r.stage].filter(Boolean).join(' · ')}
              after={<span className="chip">{r.visibility}</span>}
            />
          ) : (
            <Line
              key={r.id}
              icon={<Avatar p={{ id: r.id, name: r.name }} />}
              title={r.name}
              sub={roles[r.role] + ' · ' + (r.email || r.phone)}
              after={
                <>
                  <span className={'chip ' + r.status}>{r.status}</span>
                  <Link className="paleBtn" to={'/admin/reviews?profile=' + r.id}>
                    Details
                  </Link>
                </>
              }
            />
          )
        )}
        {!list.length && <Quiet>No matching records.</Quiet>}
        {all.length === 250 && <Quiet>Showing the first 250 records.</Quiet>}
      </section>
    </>
  )
}
export function Notifications() {
  const { notices } = useApp()
  return (
    <div className="stack">
      <Heading title="Notifications">
        <Action to="/notifications/read">Mark all read</Action>
      </Heading>
      {notices.map((n) => (
        <Link key={n.id} className={'card pad ' + (n.seen ? '' : 'active')} to={n.path}>
          {n.body}
          <small>{fmt(n.created_at)}</small>
        </Link>
      ))}
      {!notices.length && <p>No notifications yet.</p>}
    </div>
  )
}
function SavedItem({ item: { target, kind } }) {
  const state = useData(
    { person: '/people/', post: '/posts?post=', startup: '/startups/', opening: '/openings?one=' }[
      kind
    ] + target
  )
  const value = Array.isArray(state.data) ? state.data.find((x) => x.id === target) : state.data
  if (!value)
    return (
      <section className="card pad row">
        {' '}
        {state.error || (!state.data ? 'Loading…' : 'No longer listed')}
        <Save id={target} kind={kind} />
      </section>
    )
  return kind === 'post' ? (
    <Post post={value} />
  ) : kind === 'startup' ? (
    <StartupTile s={value} />
  ) : (
    <section className="card pad row between">
      {kind === 'person' ? (
        <Name p={value} />
      ) : (
        <Link to={'/startup/' + value.startup_id}>
          {value.title} · {value.name}
        </Link>
      )}
      <Save id={target} kind={kind} />
    </section>
  )
}
export function Saved() {
  const { saved } = useApp()
  return (
    <div className="stack">
      <Heading title="Saved items" />
      {saved.map((item) => (
        <SavedItem key={item.kind + item.target} item={item} />
      ))}
      {!saved.length && <p>Use a bookmark to save a post, role, person or startup.</p>}
    </div>
  )
}
export function Admin() {
  const { adminState: state } = useApp(),
    profile = Number(new URLSearchParams(useLocation().search).get('profile')),
    path = useLocation().pathname.split('/')[2],
    { run } = useApp(),
    [modal, show] = useState(null),
    close = () => show(null)
  return (
    <Result state={state}>
      {({ users, counts, reports, deals, audit, companies, registrations }) => (
        <div className="stack portal">
          {!path ? (
            <Overview {...{ counts, registrations, users, audit }} />
          ) : path === 'accounts' ? (
            <Records users={users} />
          ) : path === 'startups' ? (
            <Records companies={companies} />
          ) : path === 'log' ? (
            <>
              <Heading title="Activity log" sub="Recent account and moderation decisions." />
              <Panel title="Recent activity">
                <Audit rows={audit} />
              </Panel>
            </>
          ) : path === 'reports' ? (
            <>
              <Heading title="Reported posts" />
              {!reports.length && <p>No reports.</p>}
              {reports.map((r) => (
                <section key={r.id} className="card pad stack">
                  <b>
                    {r.reason} · {r.state}
                  </b>
                  <p>{r.body || 'Post removed'}</p>
                  {r.state === 'open' && (
                    <div className="row">
                      {['hidden', 'dismissed'].map((action) => (
                        <Action
                          key={action}
                          method="patch"
                          to={'/admin/reports/' + r.id}
                          body={{ action }}
                        >
                          {action === 'hidden' ? 'Hide post' : 'Dismiss'}
                        </Action>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </>
          ) : path === 'deals' ? (
            <>
              <Heading title="Reported funding" />
              <p>
                Matching statements require independent confirmation outside NexusGhar. No payments
                are processed here.
              </p>
              {deals.length === 0 && <p>No matching reports yet.</p>}
              {deals.map((d) => (
                <div className="card pad stack" key={d.connection_id}>
                  <b>
                    {d.name} · {npr(d.founder_npr)} · {d.state}
                  </b>
                  {d.state === 'under_review' && (
                    <div className="row">
                      {['confirmed', 'rejected'].map((state) => (
                        <Action
                          key={state}
                          confirm={'Record as ' + state + ' after independent review?'}
                          method="patch"
                          to={'/admin/deals/' + d.connection_id}
                          body={{ state }}
                        >
                          {state}
                        </Action>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </>
          ) : (
            <>
              <Heading
                title={profile ? 'Account verification' : 'Verification queue'}
                sub="Review the submitted evidence and record a decision."
              >
                <Link to={profile ? '/admin/reviews' : '/admin/accounts'} className="btn">
                  {profile ? 'All pending reviews' : 'All accounts'}
                </Link>
              </Heading>
              {!profile && !+counts.pending && <Quiet>No pending reviews.</Quiet>}
              {profile > 0 && !users.some((u) => u.id === profile) && (
                <Quiet>Profile unavailable.</Quiet>
              )}
              {users
                .filter((u) => (profile ? u.id === profile : u.status === 'pending'))
                .map((u) => (
                  <section className="card pad stack" key={u.id}>
                    <div className="row between">
                      <b>
                        {u.name} · {u.role}
                      </b>
                      <span className="tag">{u.status}</span>
                    </div>
                    <p>
                      {u.email || u.phone} · {u.heading}
                    </p>
                    <p className="body">{u.evidence}</p>
                    {u.status === 'pending' && <IdentityReview id={u.id} />}
                    {u.review_note && <small>Last review · {u.review_note}</small>}
                    <div className="row">
                      {(u.status === 'pending'
                        ? ['approved', 'rejected']
                        : u.status === 'approved'
                          ? ['revoked']
                          : []
                      ).map((status) => (
                        <button key={status} onClick={() => show({ uid: u.id, status })}>
                          Mark {status}
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
            </>
          )}
          {modal && (
            <Modal title="Record review decision" close={close}>
              <Form
                fields={[['reason', 'Reason shared with member', 'area']]}
                submit={'Mark ' + modal.status}
                save={(v) =>
                  run(
                    '/admin/profiles/' + modal.uid,
                    'patch',
                    { status: modal.status, reason: v.reason },
                    'Review recorded',
                    close
                  )
                }
              />
            </Modal>
          )}
        </div>
      )}
    </Result>
  )
}
