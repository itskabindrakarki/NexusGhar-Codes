import { ChevronLeft, ChevronRight, Trash2, PanelsTopLeft } from 'lucide-react'
import { AgendaRow, agendaItems } from './dashboards'
import { shortDate } from './parts'
import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Search, MessageCircle, Send, CalendarDays, Plus } from 'lucide-react'
import {
  useApp,
  roles,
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
const filters = { all: 'All', unread: 'Unread', requests: 'Requests', projects: 'Startups' }
const avatar = (t) => (
  <Avatar p={{ id: t.other_id, name: t.other_name, has_avatar: t.other_photo }} />
)
const context = (t) =>
  t.kind === 'direct'
    ? t.state === 'pending'
      ? t.incoming
        ? 'Message request'
        : 'Request sent'
      : roles[t.role]
    : [t.name, t.title || types[t.kind]].filter(Boolean).join(' · ')
function msgDate(ts, showTime = true) {
  const date = new Date(ts)
  const opts = { timeZone: 'Asia/Kathmandu' }
  return new Intl.DateTimeFormat(
    'en-GB',
    showTime && dateKey(date) === day()
      ? { ...opts, hour: '2-digit', minute: '2-digit' }
      : { ...opts, day: 'numeric', month: 'short', year: showTime ? undefined : 'numeric' }
  ).format(date)
}
function Threads({ id }) {
  const [search, change] = useState(''),
    [query, setQuery] = useState(''),
    [role, setRole] = useState(''),
    [filter, setFilter] = useState('all'),
    [offset, page] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim())
      page(0)
    }, 220)
    return () => clearTimeout(timer)
  }, [search])
  const rows = useData('/inbox?' + new URLSearchParams({ q: query, filter, role, offset }), 12000)
  return (
    <section className="mailRail">
      <div className="mailTools">
        <div className="row between">
          <h2>Chats</h2>
          <select
            aria-label="Filter by role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value)
              page(0)
            }}
          >
            <option value="">All roles</option>
            <option value="general">General users</option>
            <option value="mentor">Mentors</option>
            <option value="investor">Investors</option>
          </select>
        </div>
        <label className="mailSearch">
          <Search />
          <input
            type="search"
            aria-label="Search conversations"
            placeholder="Search people or startups"
            value={search}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <div className="mailFilters">
          {Object.entries(filters).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={key === filter}
              onClick={() => {
                page(0)
                setFilter(key)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="mailList" key={filter + offset + role + query}>
        <Result state={rows}>
          {({ threads }) =>
            threads.length ? (
              threads.map((t) => (
                <Link
                  className={'mailRow ' + (t.unread ? 'isUnread' : '')}
                  aria-current={id === t.key ? 'page' : undefined}
                  key={t.key}
                  to={'/messages/' + t.key}
                >
                  {avatar(t)}
                  <span className="mailDetails">
                    <span>
                      <b>{t.other_name}</b>
                      <time>{msgDate(t.updated_at)}</time>
                    </span>
                    <small>{context(t)}</small>
                    <span>
                      <span>{t.preview || 'Start the conversation'}</span>
                      {t.unread > 0 && <em aria-label={t.unread + ' unread'}>{t.unread}</em>}
                    </span>
                  </span>
                </Link>
              ))
            ) : (
              <div className="pad stack">
                <small>
                  {role || filter !== 'all' || query
                    ? 'No matching chats.'
                    : 'Open a profile and choose Message, or connect through a startup.'}
                </small>
                {query || filter !== 'all' || role ? (
                  <button
                    onClick={() => {
                      change('')
                      setFilter('all')
                      setRole('')
                      page(0)
                    }}
                  >
                    Clear filters
                  </button>
                ) : (
                  <Link to="/requests" className="accent">
                    View startup requests →
                  </Link>
                )}
              </div>
            )
          }
        </Result>
      </div>
      {(offset > 0 || rows.data?.more) && (
        <div className="mailPages row between">
          <button disabled={!offset} onClick={() => page(offset - 25)}>
            Previous
          </button>
          <small>Page {offset / 25 + 1}</small>
          <button disabled={!rows.data?.more} onClick={() => page(offset + 25)}>
            Next
          </button>
        </div>
      )}
    </section>
  )
}
export function Messages() {
  const { id } = useParams()
  const valid = /^p?[1-9]\d*$/.test(id || '')
  const selected = useData(
    valid
      ? '/inbox/thread/' + id.replace(/^p/, '') + (id.startsWith('p') ? '?type=person' : '')
      : null,
    10000
  )
  return (
    <div className="stack mailbox">
      <Heading title="Messages" sub="Personal chats and startup conversations" />
      <div className={'card mailWindow' + (id ? ' mailSelected' : '')}>
        <Threads id={id} />
        {!id ? (
          <section className="quietThread">
            <span>
              <MessageCircle />
            </span>
            <h2>Your conversations</h2>
            <p>Select a chat or open a member’s profile to send a message.</p>
            <Link to="/mentors" className="paleBtn">
              Explore mentors
            </Link>
          </section>
        ) : !valid || selected.error ? (
          <div className="quietThread">
            <p>{selected.error || 'Conversation unavailable.'}</p>
            <Link to="/messages">Back to messages</Link>
          </div>
        ) : (
          <Result state={selected}>{(c) => <Conversation key={id} c={c} />}</Result>
        )}
      </div>
    </div>
  )
}
function Conversation({ c }) {
  const { me, run, say } = useApp(),
    nav = useNavigate()
  const direct = c.kind === 'direct',
    path = direct ? '/direct/' + c.other_id : '/connections/' + c.id
  const [body, set] = useState(''),
    [modal, show] = useState(null),
    close = () => show(null)
  const [sending, busy] = useState(false),
    [history, append] = useState([]),
    [older, more] = useState(true),
    [loading, load] = useState(false)
  const rows = useData(path + '/messages', 6000),
    files = useData(c.kind === 'investment' ? path + '/files' : null)
  const scroll = useRef(),
    near = useRef(true),
    lastRead = useRef(0)
  const list = [...new Map([...history, ...(rows.data || [])].map((m) => [m.id, m])).values()].sort(
    (a, b) => a.id - b.id
  )
  const latest = list.at(-1)?.id
  const pending = direct && c.state === 'pending'
  useEffect(() => {
    if (!latest) return
    const node = scroll.current
    if (near.current && node) node.scrollTop = node.scrollHeight
    const mark = async () => {
      if (
        document.hidden ||
        !near.current ||
        lastRead.current >= latest ||
        !rows.data?.some((m) => m.author_id !== me.id && !m.read_at)
      )
        return
      lastRead.current = latest
      const ok = await run(path + '/read', 'post', { through: latest }, '')
      if (!ok) lastRead.current = 0
    }
    const track = () => {
      near.current = node.scrollHeight - node.scrollTop - node.clientHeight < 65
      mark()
    }
    mark()
    document.addEventListener('visibilitychange', mark)
    node?.addEventListener('scroll', track)
    return () => {
      document.removeEventListener('visibilitychange', mark)
      node?.removeEventListener('scroll', track)
    }
  }, [latest])
  async function previous() {
    const box = scroll.current
    const h = box.scrollHeight
    load(true)
    try {
      const old = await call(path + '/messages?before=' + list[0].id)
      near.current = false
      append([...list, ...old])
      more(old.length === 100)
      requestAnimationFrame(() => {
        if (box.isConnected) box.scrollTop += box.scrollHeight - h
      })
    } catch (e) {
      say(e.message)
    } finally {
      load(false)
    }
  }
  async function send(e) {
    e.preventDefault()
    if (!body.trim() || sending) return
    busy(true)
    near.current = true
    if (await run(path + '/messages', 'post', { body: body.trim() }, '')) {
      set('')
      if (rows.data?.length === 100) append(list)
    }
    busy(false)
  }
  return (
    <section className="chatRoom">
      <div className="chatBar">
        <Link className="mailBack" aria-label="Back to chats" to="/messages">
          <ChevronLeft />
        </Link>
        <Link className="chatIdentity" to={'/people/' + c.other_id}>
          {avatar(c)}
          <span>
            <b>{c.other_name}</b>
            <small>{context(c)}</small>
          </span>
        </Link>
        <Link className="accent" to={'/people/' + c.other_id}>
          Profile
        </Link>
      </div>
      {!direct && (
        <div className="row chatTools">
          <button onClick={() => show('booking')}>
            <CalendarDays />
            Propose meeting
          </button>
          {c.kind === 'mentoring' && me.role === 'mentor' && (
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
      )}
      <div ref={scroll} className="mailStream">
        {rows.error ? (
          <p className="error">{rows.error}</p>
        ) : !rows.data ? (
          <small>Opening chat…</small>
        ) : null}
        {rows.data?.length === 100 && older && (
          <button className="loadOld" onClick={previous} disabled={loading}>
            {loading ? 'Loading…' : 'Earlier messages'}
          </button>
        )}
        {!list.length && rows.data && (
          <div className="newChat">
            {avatar(c)}
            <h3>{c.other_name}</h3>
            <p>
              {direct
                ? 'Send a short introduction. You can continue once they accept.'
                : 'Start a conversation about ' + c.name + '.'}
            </p>
          </div>
        )}
        {list.map((m, i) => {
          const own = m.author_id === me.id,
            previous = list[i - 1],
            divider =
              !previous ||
              dateKey(new Date(m.created_at)) !== dateKey(new Date(previous.created_at))
          return (
            <div className={'msgLine' + (own ? ' sent' : '')} key={m.id}>
              {divider && <small className="msgDate">{msgDate(m.created_at, false)}</small>}
              <div className="mailBubble">{m.body}</div>
              <small>
                {new Date(m.created_at).toLocaleTimeString('en-GB', {
                  timeZone: 'Asia/Kathmandu',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {own && m.read_at ? ' · Read' : ''}
              </small>
            </div>
          )
        })}
      </div>
      {pending ? (
        <div className="requestBar">
          {c.incoming ? (
            <>
              <b>Accept this message request?</b>
              <div className="row">
                <Action
                  to={path + '/decision'}
                  body={{ state: 'declined' }}
                  message="Request declined"
                  after={() => nav('/messages', { replace: true })}
                >
                  Decline
                </Action>
                <Action
                  className="primary"
                  to={path + '/decision'}
                  body={{ state: 'accepted' }}
                  message="Request accepted"
                >
                  Accept
                </Action>
              </div>
            </>
          ) : (
            <small>Request sent. You can reply once {c.other_name} accepts.</small>
          )}
        </div>
      ) : c.state === 'declined' ? (
        <p className="pad">This conversation is unavailable.</p>
      ) : (
        <form className="mailComposer" onSubmit={send}>
          <textarea
            rows={1}
            value={body}
            maxLength={3500}
            aria-label="Message"
            placeholder={direct && c.state === 'new' ? 'Introduce yourself…' : 'Write a message…'}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                e.currentTarget.form.requestSubmit()
              }
            }}
          />
          <button
            type="submit"
            className="primary"
            aria-label="Send message"
            disabled={!body.trim() || sending}
          >
            <Send />
          </button>
        </form>
      )}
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
