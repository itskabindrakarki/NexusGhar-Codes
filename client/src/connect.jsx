import { ChevronLeft, ChevronRight, Trash2, PanelsTopLeft } from 'lucide-react'
import { AgendaRow, agendaItems } from './dashboards'
import { shortDate } from './parts'
import { useState, useEffect, useRef } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { MessageCircle, Send, CalendarDays, Plus } from 'lucide-react'
import {
  useApp,
  Avatar,
  call,
  useData,
  Result,
  Modal,
  Form,
  Action,
  Heading,
  SecureImage,
  Filter,
  fmt,
  day,
  npr,
} from './ui'
const types = {
  mentoring: 'Mentoring',
  investment: 'Investor introduction',
  invitation: 'Team invitation',
  application: 'Role application',
  access: 'Solution access',
}
const messaging = (c) => c.status === 'accepted' && c.kind !== 'access'
export function Requests() {
  const { me, run, connectionState } = useApp(),
    [params, set] = useSearchParams(),
    [modal, show] = useState(null)
  const startup = Number(params.get('startup')),
    type = params.get('type') || '',
    dir = params.get('dir') || ''
  const change = (k, v) => {
    params.set(k, v)
    set(params)
  }
  const close = () => show(null)
  return (
    <div className="stack">
      <Heading
        title="Requests"
        sub="Respond to a request here. Open Messages to chat after acceptance."
      />
      <div className="card pad filters">
        <Filter
          label="Request type"
          options={Object.entries(types)}
          value={type}
          change={(v) => change('type', v)}
        />
        <Filter
          label="Direction"
          options={['Received', 'Sent']}
          value={dir}
          change={(v) => change('dir', v)}
        />
      </div>
      {startup > 0 && (
        <div className="row">
          <b>{connectionState.data?.find((c) => c.startup_id === startup)?.name}</b>
          <button onClick={() => change('startup', '')}>Clear startup filter</button>
        </div>
      )}
      <Result state={connectionState} empty="You have no requests yet.">
        {(list) => {
          const rows = list.filter(
            (c) =>
              (!startup || c.startup_id === startup) &&
              (!type || c.kind === type) &&
              (!dir || dir === (c.sender_id === me.id ? 'Sent' : 'Received'))
          )
          return !rows.length ? (
            <div className="empty">No matching requests.</div>
          ) : (
            rows.map((c) => {
              const incoming = c.recipient_id === me.id,
                pending = ['pending', 'shortlisted'].includes(c.status)
              const changeTo = (value, title) => (
                <Action
                  className={value === 'accepted' ? 'primary' : ''}
                  to={'/connections/' + c.id}
                  method="patch"
                  body={{ status: value }}
                  confirm={
                    ['closed', 'completed', 'accepted'].includes(value)
                      ? title +
                        '? ' +
                        (value === 'accepted' && c.title
                          ? 'This adds the new member to the startup.'
                          : value === 'closed'
                            ? 'Chat and sharing will stop. Existing team membership is managed in Workspace.'
                            : '')
                      : null
                  }
                >
                  {title}
                </Action>
              )
              return (
                <article key={c.id} className="card pad stack">
                  <div className="row between">
                    <b className="accent">
                      {incoming ? 'Received' : 'Sent'} · {types[c.kind]}
                    </b>
                    <span className="tag">{c.status}</span>
                  </div>
                  <h3>
                    <Link to={'/people/' + c.other_id}>{c.other_name}</Link> ·{' '}
                    <Link to={'/startup/' + c.startup_id}>{c.name}</Link>
                  </h3>
                  {c.title && <b>{c.title}</b>}
                  <p>{c.note}</p>
                  <small>{fmt(c.created_at)} NPT</small>
                  {c.deal && (
                    <p>
                      Funding report · {c.deal.replaceAll('_', ' ')} · Founder{' '}
                      {c.founder_npr ? npr(c.founder_npr) : 'pending'} · Investor{' '}
                      {c.investor_npr ? npr(c.investor_npr) : 'pending'}
                    </p>
                  )}
                  <div className="row">
                    {pending &&
                      (incoming ? (
                        <>
                          {changeTo('accepted', c.kind === 'access' ? 'Grant access' : 'Accept')}
                          {c.kind === 'application' &&
                            c.status === 'pending' &&
                            changeTo('shortlisted', 'Shortlist')}
                          {changeTo('declined', 'Decline')}
                        </>
                      ) : (
                        changeTo('withdrawn', 'Withdraw')
                      ))}
                    {messaging(c) && (
                      <Link className="primary" to={'/messages/' + c.id}>
                        Message
                      </Link>
                    )}
                    {c.status === 'accepted' && (
                      <>
                        {c.kind === 'mentoring' &&
                          me.id === c.owner_id &&
                          changeTo('completed', 'Complete mentoring')}
                        {changeTo(
                          'closed',
                          c.kind === 'access' ? 'End access' : 'Close conversation'
                        )}
                      </>
                    )}
                    {c.kind === 'mentoring' && c.status === 'completed' && me.id === c.owner_id && (
                      <button onClick={() => show(c)}>
                        {c.stars ? 'Update rating' : 'Rate mentor'}
                      </button>
                    )}
                  </div>
                </article>
              )
            })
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
export function Messages() {
  const { id } = useParams(),
    { me, connections, run, connectionState } = useApp(),
    threads = connections.filter(messaging),
    c = threads.find((x) => x.id === +id)
  const [body, set] = useState(''),
    [modal, show] = useState(null),
    close = () => show(null)
  const path = '/connections/' + id,
    rows = useData(c ? path + '/messages' : null, 10000),
    files = useData(c?.kind === 'investment' ? path + '/files' : null)
  const bottom = useRef()
  useEffect(() => {
    set('')
    show(null)
  }, [id])
  const avatar = (t) => (
    <Avatar p={{ id: t.other_id, name: t.other_name, has_avatar: t.other_photo }} />
  )
  useEffect(() => {
    if (rows.data) {
      bottom.current?.scrollIntoView({ block: 'nearest' })
      if (rows.data.some((x) => x.author_id !== me.id && !x.read_at))
        call(path + '/read', 'post').catch(() => {})
    }
  }, [rows.data?.[0]?.id])
  return (
    <div className="stack">
      <Heading title="Messages" sub="Only accepted connections can exchange messages." />
      <div className="inbox">
        <section className="card stack threads">
          <h3>Conversations</h3>
          {connectionState.error && <p>{connectionState.error}</p>}
          {threads.map((t) => (
            <Link
              className={'thread ' + (c === t ? 'active' : '')}
              key={t.id}
              to={'/messages/' + t.id}
            >
              {avatar(t)}
              <span>
                <strong>{t.other_name}</strong> {t.unread > 0 && <b>({t.unread})</b>}
                <small>
                  {t.name} · {t.title || types[t.kind]}
                </small>
              </span>
            </Link>
          ))}
          {!threads.length && (
            <Link className="accent" to="/requests">
              Check requests
            </Link>
          )}
        </section>
        {!c ? (
          <section className="card pad stack quietChat">
            <MessageCircle />
            <h2>{threads.length ? 'Select a conversation' : 'Your conversations'}</h2>
            <p>
              {threads.length
                ? 'Choose a person to open your messages.'
                : 'Accept a request to start a private conversation.'}
            </p>
            <Link className="paleBtn" to="/requests">
              View requests
            </Link>
          </section>
        ) : (
          <section className="card pad stack conversation">
            <Link className="row chatPerson" to={'/people/' + c.other_id}>
              {avatar(c)}
              <div className="lineInfo">
                <h2>{c.other_name}</h2>
                <small>
                  {c.name} · {c.title || types[c.kind]}
                </small>
              </div>
            </Link>
            <div className="row chatTools">
              <button onClick={() => show('booking')}>
                <CalendarDays />
                Propose meeting
              </button>
              {me.role === 'mentor' && (
                <button onClick={() => show('proposal')}>Send proposal</button>
              )}
              {c.kind === 'investment' && (
                <>
                  <button onClick={() => show('files')}>Shared files</button>
                  {!['confirmed', 'under_review'].includes(c.deal) && (
                    <button onClick={() => show('deal')}>Report funding</button>
                  )}
                </>
              )}
            </div>
            <div className="messages stack">
              <Result state={rows} empty="Send the first message below.">
                {(list) =>
                  [...list].reverse().map((m) => (
                    <div key={m.id} className={'bubble ' + (m.author_id === me.id ? 'mine' : '')}>
                      {m.body}
                      <small>
                        {fmt(m.created_at)} {m.author_id === me.id && m.read_at ? ' · Read' : ''}
                      </small>
                    </div>
                  ))
                }
              </Result>
              <div ref={bottom} />
            </div>
            <form
              className="row"
              onSubmit={async (e) => {
                e.preventDefault()
                if (await run(path + '/messages', 'post', { body }, '')) set('')
              }}
            >
              <input
                value={body}
                required
                maxLength={3500}
                aria-label="Message"
                placeholder="Write a message…"
                onChange={(e) => set(e.target.value)}
              />
              <button className="primary">
                <Send />
                Send
              </button>
            </form>
            {modal === 'booking' && (
              <Modal title="Propose a 30-minute meeting" close={close}>
                <Form
                  fields={[
                    ['title', 'Topic'],
                    ['starts_at', 'Date and time in Nepal', 'datetime-local'],
                    ['url', 'HTTPS meeting link (optional)', 'url', true],
                  ]}
                  save={(v) =>
                    run(
                      path + '/meetings',
                      'post',
                      { ...v, starts_at: new Date(v.starts_at + ':00+05:45').toISOString() },
                      'Meeting proposed',
                      close
                    )
                  }
                />
              </Modal>
            )}
            {modal === 'proposal' && (
              <Modal title="Support this startup" close={close}>
                <Form
                  fields={[
                    ['kind', 'Type', ['task', 'milestone', 'feedback']],
                    ['title', 'Title'],
                    ['body', 'Details', 'area'],
                  ]}
                  save={(v) => run(path + '/proposal', 'post', v, 'Sent to founder', close)}
                />
              </Modal>
            )}
            {modal === 'deal' && (
              <Modal title="Report completed funding" close={close}>
                <p>
                  Report funds actually received or sent. Matching amounts go to staff for a manual
                  review. No payment takes place here.
                </p>
                <Form
                  fields={[['amount', 'Whole Nepalese rupees', 'number', false, { min: 1 }]]}
                  save={(v) =>
                    run(
                      path + '/deal',
                      'post',
                      { amount: +v.amount },
                      'Report saved. Check Requests for status.',
                      close
                    )
                  }
                />
              </Modal>
            )}
            {modal === 'files' && (
              <Modal title="Shared files" close={close}>
                {c.owner_id === me.id && (
                  <Link className="accent" to={'/workspace/' + c.startup_id}>
                    Manage sharing in Workspace → Files
                  </Link>
                )}
                <Result state={files} empty="No active shares.">
                  {(list) =>
                    list.map((f) => (
                      <div key={f.id}>
                        <b>{f.name}</b>
                        <p>
                          {f.purpose} · Until {fmt(f.expires_at)}
                        </p>
                        <SecureImage src={'/files/' + f.id} alt={f.name} />
                      </div>
                    ))
                  }
                </Result>
              </Modal>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
const dateKey = (d) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kathmandu' }).format(new Date(d))
export function Schedule() {
  const { me, run, work } = useApp(),
    meetings = useData('/meetings'),
    todos = useData('/todos'),
    [params] = useSearchParams()
  const requested = params.get('day') || ''
  const [date, pick] = useState(
      /^\d{4}-\d{2}-\d{2}$/.test(requested) &&
        Number.isFinite(Date.parse(requested)) &&
        new Date(requested).toISOString().slice(0, 10) === requested
        ? requested
        : day()
    ),
    [add, set] = useState(params.get('add') === 'yes')
  const [y, m] = date.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1, 1)),
    monthLength = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const shift = (step) => pick(new Date(Date.UTC(y, m - 1 + step, 1)).toISOString().slice(0, 10))
  const entries = agendaItems(
    todos.data || [],
    work.data?.tasks || [],
    (meetings.data || []).filter((t) => t.status !== 'cancelled')
  )
  const selected = entries.filter((t) => t.due === date),
    planned = selected.filter((t) => !t.meeting),
    done = planned.filter((t) => t.done).length
  const next = entries.filter((t) => t.due > date && !t.done).slice(0, 6)
  const key = (t) => [t.meeting, t.personal, t.id].join('-')
  const selectedTitle = new Date(date).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  })
  return (
    <div className="stack schedule">
      <Heading
        title="My schedule"
        sub="Personal to-dos, team deadlines and meetings in Nepal time."
      >
        <button className="primary" onClick={() => set(true)}>
          <Plus /> Add to-do
        </button>
      </Heading>
      <div className="scheduleGrid">
        <section className="card pad">
          <div className="row between calendarHead">
            <h2>
              {first.toLocaleDateString('en-GB', {
                month: 'long',
                year: 'numeric',
                timeZone: 'UTC',
              })}
            </h2>
            <div className="row">
              <button className="icon" aria-label="Previous month" onClick={() => shift(-1)}>
                <ChevronLeft />
              </button>
              <button onClick={() => pick(day())}>Today</button>
              <button className="icon" aria-label="Next month" onClick={() => shift(1)}>
                <ChevronRight />
              </button>
            </div>
          </div>
          <div className="monthGrid">
            {'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map((n) => (
              <span key={n}>{n}</span>
            ))}
            {Array.from(
              { length: 7 * Math.ceil((first.getUTCDay() + monthLength) / 7) },
              (_, i) => {
                const k = new Date(Date.UTC(y, m - 1, 1 - first.getUTCDay() + i))
                    .toISOString()
                    .slice(0, 10),
                  all = entries.filter((t) => t.due === k && !t.done)
                return (
                  <button
                    key={k}
                    aria-pressed={k === date}
                    aria-label={k + ' · ' + all.length + ' scheduled'}
                    className={
                      k.slice(0, 7) !== date.slice(0, 7) ? 'outside' : k === day() ? 'current' : ''
                    }
                    onClick={() => pick(k)}
                  >
                    {Number(k.slice(-2))}
                    <span className="dayDots">
                      {all.some((t) => t.personal) && <i className="violet" />}
                      {all.some((t) => !t.personal && !t.meeting) && <i />}
                      {all.some((t) => t.meeting) && <i className="orange" />}
                    </span>
                  </button>
                )
              }
            )}
          </div>
          <div className="legend">
            <span>
              <i className="violet" />
              Personal
            </span>
            {me.role === 'general' && (
              <span>
                <i />
                Team
              </span>
            )}
            <span>
              <i className="orange" />
              Meeting
            </span>
          </div>
        </section>
        <section className="card pad dayList">
          <div className="row between">
            <h2>{selectedTitle}</h2>
            {date === day() && <span className="chip done">Today</span>}
          </div>
          <div className="row dayProgress">
            <small>
              {done} of {planned.length} to-dos done
            </small>
            <progress aria-label="Daily completion" value={done} max={planned.length || 1} />
          </div>
          {selected.map((t) => (
            <AgendaRow
              key={key(t)}
              item={t}
              showDate={false}
              after={
                t.personal ? (
                  <Action
                    className="icon"
                    aria-label={'Delete ' + t.title}
                    method="delete"
                    to={'/todos/' + t.id}
                    confirm="Delete task?"
                  >
                    <Trash2 />
                  </Action>
                ) : null
              }
            />
          ))}
          {!selected.length && <p>Nothing scheduled for this day.</p>}
          <div className="row between dayFoot">
            <button className="smallLink" onClick={() => set(true)}>
              <Plus /> Add a to-do for {shortDate(date)}
            </button>
            {me.role === 'general' && (
              <Link className="smallLink" to="/workspace">
                <PanelsTopLeft />
                Team tasks
              </Link>
            )}
          </div>
        </section>
      </div>
      <section className="card pad">
        <h2>Coming up</h2>
        {next.map((t) => (
          <AgendaRow key={key(t)} item={t} />
        ))}
        {!next.length && (
          <p className="feedQuiet">No upcoming deadlines or meetings after this date.</p>
        )}
      </section>
      <h2>Meetings</h2>
      <Result state={meetings} empty="Propose a meeting from a conversation.">
        {(list) =>
          list.map((t) => (
            <article className="card pad stack" key={t.id}>
              <b>
                {fmt(t.starts_at)} · {t.title}
              </b>
              <p>
                {t.counterpart} · {t.name} · {t.status}
              </p>
              <div className="row">
                {t.url && t.status === 'confirmed' && (
                  <a className="primary" href={t.url} target="_blank" rel="noreferrer">
                    Join meeting
                  </a>
                )}
                {['proposed', 'confirmed'].includes(t.status) &&
                  ['confirmed', 'cancelled', 'completed']
                    .filter(
                      (v) =>
                        v === 'cancelled' ||
                        (v === 'confirmed'
                          ? t.status === 'proposed' && t.creator !== me.id
                          : t.status === 'confirmed' && Date.parse(t.starts_at) <= Date.now())
                    )
                    .map((v) => (
                      <Action key={v} to={'/meetings/' + t.id} method="patch" body={{ status: v }}>
                        {v === 'confirmed' ? 'Confirm' : v === 'completed' ? 'Complete' : 'Cancel'}
                      </Action>
                    ))}
              </div>
            </article>
          ))
        }
      </Result>
      {add && (
        <Modal title="Add personal task" close={() => set(false)}>
          <Form
            initial={{ due: date }}
            fields={[
              ['title', 'Task'],
              ['due', 'Due date', 'date'],
            ]}
            save={(v) =>
              run('/todos', 'post', v, 'Added', () => {
                set(false)
                pick(v.due)
              })
            }
          />
        </Modal>
      )}
    </div>
  )
}
