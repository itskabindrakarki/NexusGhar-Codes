import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Inbox,
  Send,
  Handshake,
  History,
  ArrowUpRight,
  MessageSquare,
  CircleCheck,
  Star,
  GraduationCap,
  UserPlus,
  BriefcaseBusiness,
  KeyRound,
  TrendingUp,
  ChevronRight,
} from 'lucide-react'
import {
  Action,
  Avatar,
  Form,
  Heading,
  Modal,
  Result,
  fmt,
  npr,
  roles,
  useApp,
  useData,
} from './ui'

const kinds = {
  mentoring: [GraduationCap, 'Mentoring request', 'Accept to plan a session together.'],
  invitation: [UserPlus, 'Team invitation', 'Accept to join the startup and open its workspace.'],
  investment: [
    TrendingUp,
    'Investor introduction',
    'Accept to start a discussion. Funding remains a separate decision.',
  ],
  access: [
    KeyRound,
    'Solution access',
    'Grant access to the private problem and solution. Workspace files stay private.',
  ],
  application: [
    BriefcaseBusiness,
    'Role application',
    'Accept to fill this opening and add the applicant to your team.',
  ],
}
const tabs = {
  review: [
    Inbox,
    'Needs a reply',
    'You’re all caught up',
    'New requests addressed to you will appear here.',
  ],
  sent: [
    Send,
    'Sent',
    'No replies pending',
    'Requests you send will stay here until someone responds.',
  ],
  active: [
    Handshake,
    'Active',
    'No active connections',
    'Accepted requests appear here. You can continue conversations in Messages.',
  ],
  history: [
    History,
    'History',
    'No past requests',
    'Completed, closed, withdrawn and declined requests appear here.',
  ],
}
const titles = { general: 'Requests', mentor: 'Mentoring requests', investor: 'Deal pipeline' }
const subtitles = {
  general: 'Manage applications, invitations and startup introductions.',
  mentor: 'Review session requests and keep in touch with founders.',
  investor: 'Review introductions and follow your conversations with founders.',
}
function RequestRow({ c, tab, move, rate }) {
  const { me } = useApp()
  const incoming = me.id === c.recipient_id,
    [Icon, label, explanation] = c.is_company
      ? [
          BriefcaseBusiness,
          'Job application',
          'Open a private chat to discuss this job. No hiring decision is recorded.',
        ]
      : kinds[c.kind]
  const waiting = ['pending', 'shortlisted'].includes(c.status)
  const status =
    c.status === 'pending'
      ? incoming
        ? 'New'
        : 'Awaiting reply'
      : c.status === 'accepted'
        ? 'Active'
        : c.status
  const accept = c.is_company
    ? 'Start conversation'
    : c.kind === 'access'
      ? 'Grant access'
      : 'Accept'
  const change = (value, text, style = '') => {
    const confirm = {
      accepted: explanation + ' Continue?',
      closed: c.is_company
        ? 'Close this hiring conversation?'
        : c.kind === 'access'
          ? 'End access to this solution?'
          : 'Close this conversation and any shared file access? Team membership is managed in Workspace.',
      completed: 'Complete this mentorship and close the conversation?',
      declined: 'Decline this request?',
      withdrawn: 'Withdraw your request?',
    }[value]
    return (
      <Action
        className={style}
        to={'/connections/' + c.id}
        method="patch"
        body={{ status: value }}
        confirm={confirm}
        message={
          {
            accepted: c.is_company
              ? 'Conversation started'
              : c.kind === 'access'
                ? 'Access granted'
                : 'Request accepted',
            closed: 'Connection closed',
            completed: 'Mentorship completed',
            shortlisted: 'Applicant shortlisted',
            declined: 'Request declined',
            withdrawn: 'Request withdrawn',
          }[value]
        }
        after={() => {
          if (value === 'accepted') move('active')
          else if (value === 'completed') move('history')
        }}
      >
        {text}
      </Action>
    )
  }
  return (
    <article className={'requestCard card kind-' + c.kind}>
      <div className="requestTop">
        <span className="requestType">
          <Icon />
          {label}
        </span>
        <span className={'requestStatus is-' + c.status}>{status}</span>
        <time dateTime={c.created_at}>{fmt(c.created_at)} NPT</time>
      </div>
      <div className="requestContent">
        <Link to={'/people/' + c.other_id} className="requestName">
          <Avatar p={{ id: c.other_id, name: c.other_name, has_avatar: c.other_photo }} />
          <span>
            <b>{c.other_name}</b>
            <small>
              {incoming ? 'From' : 'To'} ·{' '}
              {c.other_id === c.owner_id
                ? c.is_company
                  ? 'Employer'
                  : 'Founder'
                : roles[c.other_role]}
            </small>
          </span>
        </Link>
        <Link
          to={(c.is_company ? '/companies/' : '/startup/') + c.startup_id}
          className="requestVenture"
        >
          <span>
            <b>{c.name}</b>
            <small>{[c.title, c.pay].filter(Boolean).join(' · ') || 'View startup'}</small>
          </span>
          <ArrowUpRight />
        </Link>
      </div>
      <p className="requestNote">{c.note}</p>
      {c.deal && (
        <div className="fundNote">
          <b>Funding report · {c.deal.replaceAll('_', ' ')}</b>
          <small>
            Founder {c.founder_npr ? npr(c.founder_npr) : 'pending'} · Investor{' '}
            {c.investor_npr ? npr(c.investor_npr) : 'pending'}
          </small>
        </div>
      )}
      {tab !== 'history' ||
      (c.kind === 'mentoring' && c.status === 'completed' && c.owner_id === me.id) ? (
        <footer>
          <small>
            {waiting
              ? incoming
                ? explanation
                : 'Waiting for ' + c.other_name + ' to respond.'
              : c.status === 'completed'
                ? 'How was your mentoring session?'
                : c.kind === 'access'
                  ? 'Solution access is active.'
                  : 'You’re connected.'}
          </small>
          <div className="requestButtons">
            {waiting &&
              (!incoming ? (
                change('withdrawn', 'Withdraw')
              ) : (
                <>
                  {change('declined', 'Decline', 'subtleDecline')}
                  {c.kind === 'application' &&
                    c.status === 'pending' &&
                    change('shortlisted', 'Shortlist')}
                  {change('accepted', accept, 'primary')}
                </>
              ))}
            {c.status === 'accepted' && (
              <>
                {change(
                  'closed',
                  c.kind === 'access' ? 'End access' : 'Close conversation',
                  'plain'
                )}
                {c.kind === 'mentoring' &&
                  me.id === c.owner_id &&
                  change('completed', 'Complete mentoring')}
                {c.kind !== 'access' ? (
                  <Link className="btn primary" to={'/messages/' + c.id}>
                    <MessageSquare />
                    Message
                  </Link>
                ) : (
                  !incoming && (
                    <Link className="btn primary" to={'/startup/' + c.startup_id}>
                      View solution
                    </Link>
                  )
                )}
              </>
            )}
            {c.kind === 'mentoring' && c.status === 'completed' && me.id === c.owner_id && (
              <button onClick={() => rate(c)}>
                <Star />
                {c.stars ? 'Update rating' : 'Rate mentor'}
              </button>
            )}
          </div>
        </footer>
      ) : null}
    </article>
  )
}
export function Requests() {
  const { me, run } = useApp()
  const [params, set] = useSearchParams()
  const [modal, show] = useState(null)
  const close = () => show(null)
  const result = useData('/requests?' + params.toString(), 30000)
  function move(tab, offset = 0) {
    const next = new URLSearchParams(params)
    if (tab !== result.data?.tab) next.delete('focus')
    next.set('tab', tab)
    if (offset) next.set('offset', offset)
    else next.delete('offset')
    set(next, { replace: true })
  }
  const context = [
    params.get('dir'),
    params.get('type') === 'application' ? 'Applications' : kinds[params.get('type')]?.[1],
    params.get('startup') && (result.data?.items[0]?.name || 'Selected listing'),
  ].filter(Boolean)
  return (
    <div className="requestPage stack">
      <Heading title={titles[me.role]} sub={subtitles[me.role]} />
      {context.length > 0 && (
        <div className="row requestScope">
          <b>{context.join(' · ')}</b>
          <Link to="/requests">
            View all requests <ChevronRight />
          </Link>
        </div>
      )}
      <Result state={result}>
        {({ counts, tab, items, offset }) => {
          const [Symbol, , title, help] = tabs[tab]
          return (
            <>
              <nav className="card requestTabs" aria-label="Request views">
                {Object.entries(tabs).map(([key, [Icon, name]]) => (
                  <button key={key} aria-pressed={key === tab} onClick={() => move(key)}>
                    <Icon />
                    {name}
                    <span>{counts[key]}</span>
                  </button>
                ))}
              </nav>
              {!items.length ? (
                <div className="card requestEmpty">
                  {tab === 'review' ? <CircleCheck /> : <Symbol />}
                  <h2>{offset ? 'No more requests' : title}</h2>
                  <p>{help}</p>
                  {!offset &&
                    (counts.review && tab !== 'review' ? (
                      <button className="primary" onClick={() => move('review')}>
                        Review new requests
                      </button>
                    ) : params.get('type') === 'application' ? (
                      <Link className="btn" to="/opportunities">
                        Browse opportunities <ChevronRight />
                      </Link>
                    ) : (
                      <Link className="btn" to="/startups">
                        Explore startups <ChevronRight />
                      </Link>
                    ))}
                </div>
              ) : (
                items.map((c) => <RequestRow key={c.id} {...{ c, tab, move }} rate={show} />)
              )}
              {(offset > 0 || counts[tab] > offset + 20) && (
                <div className="row between">
                  <button disabled={!offset} onClick={() => move(tab, Math.max(0, offset - 20))}>
                    Previous
                  </button>
                  <small>Page {Math.floor(offset / 20) + 1}</small>
                  <button
                    disabled={counts[tab] <= offset + 20}
                    onClick={() => move(tab, offset + 20)}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )
        }}
      </Result>
      {modal && (
        <Modal title="Public mentor review" close={close}>
          <Form
            fields={[
              ['stars', 'Rating out of five', 'number', false, { min: 1, max: 5 }],
              ['note', 'Feedback', 'area'],
            ]}
            initial={{ stars: modal.stars || '' }}
            save={(v) =>
              run(
                '/connections/' + modal.id + '/review',
                'post',
                { ...v, stars: +v.stars },
                'Review published',
                close
              )
            }
          />
        </Modal>
      )}
    </div>
  )
}
