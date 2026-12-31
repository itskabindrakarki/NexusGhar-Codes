import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Eye,
  FileText,
  Mail,
  GraduationCap,
  TrendingUp,
  PanelsTopLeft,
  Plus,
  Inbox,
  CalendarDays,
  Clock,
  SquareCheckBig,
  Bookmark,
  Star,
  ChartColumn,
  Compass,
  Rocket,
  Building2,
  User,
  Info,
  MessageCircle,
  ChevronRight,
} from 'lucide-react'
import { useApp, useData, Heading, Result, Avatar, fmt } from './ui'
import {
  Panel,
  Emblem,
  Metrics,
  Line,
  Tick,
  Quiet,
  plural,
  prettyDate,
  shortDate,
  longDate,
  dateInNepal,
} from './parts'
import { dates, Graph, Period } from './ViewChart'
import { EditProfile } from './profile-editor'
const count = (rows) => rows.reduce((n, r) => n + r.views, 0)
const sentApps = '/requests?type=application&dir=Sent',
  invites = '/requests?type=invitation&dir=Received'
const viewGroups = [
  [
    'founder',
    'Startup owners',
    'var(--ng-role-founder)',
    'General members who own at least one active startup on NexusGhar.',
  ],
  ['mentor', 'Mentors', 'var(--ng-role-mentor)', 'People visiting from a mentor account.'],
  ['investor', 'Investors', 'var(--ng-role-investor)', 'People visiting from an investor account.'],
  [
    'general',
    'General members',
    'var(--ng-role-general)',
    'People without an active startup of their own. This includes teammates and people who only manage a company.',
  ],
]

function Traffic({ data, period, source, compact = false }) {
  const [explained, explain] = useState('')
  const company = String(source).startsWith('company-')
  const days = dates(period, data.today)
  const chosen = (v) =>
    source === 'profile'
      ? v.kind === 'profile'
      : company
        ? v.kind === 'company' && v.target === Number(source.slice(8))
        : v.kind === 'startup' && v.target === Number(source)
  const rows = data.rows.filter((v) => chosen(v) && v.day >= days[0]),
    total = count(rows)
  const unique = data.visitors.find(chosen)?.[period === 7 ? 'weekly' : 'monthly'] || 0
  const values = days.map((d) => count(rows.filter((v) => v.day === d)))
  const byDay = days
    .slice()
    .reverse()
    .filter((d) => rows.some((v) => v.day === d))
  return (
    <>
      <div className="trafficGrid">
        <section className="card trafficChart">
          <div className="trafficStats">
            {[
              [
                source === 'profile'
                  ? 'Profile views'
                  : company
                    ? 'Company views'
                    : 'Startup views',
                total,
              ],
              ['Unique visitors', unique],
              ['Views today', values.at(-1)],
            ].map(([title, n]) => (
              <div key={title}>
                {title}
                <b>{n}</b>
              </div>
            ))}
          </div>
          <Graph key={period + source} values={values} days={days} />
        </section>
        <Panel title="Views by audience" className="trafficRoles">
          {viewGroups.map(([key, label, color, description]) => {
            const n = count(rows.filter((x) => x.viewer_role === key)),
              percent = (100 * n) / (total || 1)
            return (
              <div className="oneRole" key={key}>
                <div className="row">
                  <button
                    type="button"
                    className="audienceHelp"
                    aria-label={'About ' + label}
                    aria-expanded={explained === key}
                    onClick={() => explain(explained === key ? '' : key)}
                  >
                    {label}
                    <Info aria-hidden="true" />
                  </button>
                  <b>{n}</b>
                  <small>{Math.round(percent)}%</small>
                </div>
                {explained === key && <p className="audienceNote">{description}</p>}
                <div>
                  <i style={{ width: percent + '%', background: color }} />
                </div>
              </div>
            )
          })}
        </Panel>
      </div>
      {!compact && (
        <>
          <p className="trafficNote">
            <Info /> One view per visitor profile per day in Nepal. Your visits are excluded.
            Visitor identities stay private.
          </p>
          <Panel title="Recent activity" extra={<small>Last {period} days</small>}>
            {byDay.length ? (
              byDay.map((d) => {
                const hits = rows.filter((r) => r.day === d)
                return (
                  <Line
                    key={d}
                    icon={
                      <span className="metricIcon color0">
                        <Eye />
                      </span>
                    }
                    title={prettyDate(d)}
                    sub={viewGroups
                      .map(([key, label]) => {
                        const n = count(hits.filter((v) => v.viewer_role === key))
                        return n
                          ? n + ' ' + (n === 1 ? label.slice(0, -1) : label).toLowerCase()
                          : ''
                      })
                      .filter(Boolean)
                      .join(' · ')}
                    after={<b>{plural(count(hits), 'view')}</b>}
                  />
                )
              })
            ) : (
              <Quiet>When someone visits this page, daily totals will appear here.</Quiet>
            )}
          </Panel>
        </>
      )}
    </>
  )
}
export function Views() {
  const { me, work } = useApp(),
    state = useData('/views/summary'),
    [period, set] = useState(30),
    [params, change] = useSearchParams()
  const owned = work.data?.teams.filter((s) => s.owner_id === me.id) || []
  const employers = useData(me.role === 'general' ? '/companies' : null)
  const companies = employers.data?.filter((c) => !c.archived) || []
  const selected = companies.find((c) => c.id === +params.get('company'))
  const source = selected
    ? 'company-' + selected.id
    : owned.some((s) => s.id === +params.get('startup'))
      ? params.get('startup')
      : 'profile'
  return (
    <div className="stack portal">
      <Heading
        title="Views"
        sub={'See how many people visit your pages and which audiences you reach.'}
      >
        <Link
          className="btn"
          to={
            selected
              ? '/companies/' + selected.id
              : source === 'profile'
                ? '/profile'
                : '/startup/' + source
          }
        >
          {selected ? <Building2 /> : source === 'profile' ? <User /> : <Rocket />}
          {selected ? 'View company' : source === 'profile' ? 'View my profile' : 'View startup'}
        </Link>
      </Heading>
      <div className="row between viewing">
        <label>
          Viewing
          <select
            value={source}
            onChange={(e) =>
              change(
                e.target.value.startsWith('company-')
                  ? { company: e.target.value.slice(8) }
                  : e.target.value === 'profile'
                    ? {}
                    : { startup: e.target.value }
              )
            }
          >
            <option value="profile">My profile</option>
            {owned.length > 0 && (
              <optgroup label="My startups">
                {owned.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            )}
            {companies.length > 0 && (
              <optgroup label="My companies">
                {companies.map((c) => (
                  <option key={c.id} value={'company-' + c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <Period period={period} set={set} />
      </div>
      <Result state={state}>
        {(data) => <Traffic data={data} source={source} period={period} />}
      </Result>
    </div>
  )
}

export function agendaItems(todos, tasks, meetings) {
  return [
    ...todos.map((t) => ({ ...t, personal: true, done: t.done })),
    ...tasks.map((t) => ({ ...t, done: t.state === 'done' })),
    ...meetings.map((t) => ({
      ...t,
      due: dateInNepal(t.starts_at),
      meeting: true,
      done: t.status === 'completed',
    })),
  ].sort((a, b) => (a.due || 'z').localeCompare(b.due || 'z'))
}
export function AgendaRow({ item, showDate = true, after }) {
  const { personal, meeting, name, due, title, done } = item
  return (
    <div className={'panelLine agendaLine ' + (done ? 'finished' : '')}>
      {meeting ? <CalendarDays /> : <Tick item={item} personal={personal} />}
      <Link
        className="lineInfo"
        to={
          meeting
            ? '/messages/' + item.connection_id
            : personal
              ? '/schedule?day=' + due
              : '/workspace/' + item.startup_id
        }
      >
        <strong>{title}</strong>
        <small>
          <i className={personal ? 'violet' : meeting ? 'orange' : ''} />
          {personal
            ? 'Personal'
            : meeting
              ? item.counterpart + ' · ' + fmt(item.starts_at).split(', ').at(-1)
              : name}
        </small>
      </Link>
      {showDate ? <span>{shortDate(due)}</span> : after}
    </div>
  )
}
function MyTeams({ traffic }) {
  const { work, me } = useApp()
  return (
    <Result state={work}>
      {({ teams, tasks }) => {
        const mine = teams.filter((s) => s.owner_id === me.id),
          joined = teams.filter((s) => s.owner_id !== me.id)
        return (
          <>
            <Panel title="My startups" to="/mine">
              {mine.length ? (
                mine.map((s) => (
                  <div className="venture" key={s.id}>
                    <Line
                      icon={<Emblem s={s} size={46} />}
                      title={s.name}
                      to={'/startup/' + s.id}
                      sub={
                        s.stage +
                        ' · ' +
                        (s.visibility === 'invite'
                          ? 'Invite only'
                          : s.visibility[0].toUpperCase() + s.visibility.slice(1))
                      }
                    />
                    <div className="ventureStats">
                      {[
                        [
                          traffic
                            ? count(
                                traffic.rows.filter(
                                  (v) => v.kind === 'startup' && v.target === s.id
                                )
                              )
                            : '–',
                          'Views · 30d',
                          '/views?startup=' + s.id,
                        ],
                        [s.open_count, 'Open roles', '/startup/' + s.id],
                        [
                          s.applicants,
                          'Applicants',
                          '/requests?type=application&dir=Received&startup=' + s.id,
                        ],
                      ].map(([n, label, to]) => (
                        <Link key={label} to={to}>
                          <b>{n}</b>
                          <small>{label}</small>
                        </Link>
                      ))}
                    </div>
                    <div className="row ventureLinks">
                      <Link to="/mentors" className="smallLink">
                        <GraduationCap /> Find a mentor
                      </Link>
                      <Link to="/investors" className="smallLink">
                        <TrendingUp /> Meet investors
                      </Link>
                    </div>
                  </div>
                ))
              ) : (
                <Quiet to="/create" action="Create your first startup">
                  Add your idea, your team and the help you need.
                </Quiet>
              )}
            </Panel>
            <Panel title="Teams I’ve joined" to="/workspace" link="Workspace">
              {joined.length ? (
                joined.map((s) => (
                  <Line
                    key={s.id}
                    icon={<Emblem s={s} />}
                    title={s.name}
                    to={'/workspace/' + s.id}
                    sub={
                      s.position +
                      ' · ' +
                      plural(
                        tasks.filter((t) => t.startup_id === s.id && t.state !== 'done').length,
                        'open task'
                      )
                    }
                  />
                ))
              ) : (
                <Quiet to="/opportunities" action="Browse opportunities">
                  Your teams appear here when you join a startup.
                </Quiet>
              )}
            </Panel>
          </>
        )
      }}
    </Result>
  )
}
function ConnectionsPanel({ title, rows, to, empty, requests = false }) {
  return (
    <Panel title={title} to={to}>
      {!rows.length ? (
        <Quiet>{empty}</Quiet>
      ) : (
        rows.slice(0, 5).map((c) => {
          const advisor = ['mentoring', 'investment'].includes(c.kind)
          return requests ? (
            <div className="intro" key={c.id}>
              <Line
                icon={
                  <Avatar p={{ name: c.other_name, id: c.other_id, has_avatar: c.other_photo }} />
                }
                title={c.other_name}
                sub={c.name}
                after={
                  <Link className="paleBtn" to={to + '&startup=' + c.startup_id}>
                    Review
                  </Link>
                }
              />
              <p className="body">{c.note}</p>
            </div>
          ) : (
            <Line
              key={c.id}
              title={advisor ? c.name : c.title || c.name}
              icon={
                <Emblem
                  s={{
                    id: c.startup_id,
                    name: c.name,
                    logo_version: c.logo_version,
                    is_company: c.is_company,
                  }}
                  size={40}
                />
              }
              to={
                c.status === 'accepted'
                  ? '/messages/' + c.id
                  : to + (to.includes('?') ? '&' : '?') + 'startup=' + c.startup_id
              }
              sub={advisor ? c.other_name : c.name + ' · ' + c.other_name}
              after={
                <span className={'chip ' + c.status}>
                  {c.deal?.replaceAll('_', ' ') || c.status}
                </span>
              }
            />
          )
        })
      )}
    </Panel>
  )
}

function FounderDashboard({ traffic, meetings }) {
  const { connections, work, me } = useApp(),
    todos = useData('/todos')
  const companies = useData('/companies').data?.filter((c) => !c.archived) || []
  const applications = connections.filter((c) => c.sender_id === me.id && c.kind === 'application')
  const invitations = connections.filter(
    (c) => c.recipient_id === me.id && c.kind === 'invitation' && c.status === 'pending'
  )
  const experts = connections.filter(
    (c) =>
      ['investment', 'mentoring'].includes(c.kind) && ['pending', 'accepted'].includes(c.status)
  )
  const upcoming = agendaItems(todos.data || [], work.data?.tasks || [], meetings).filter(
    (t) => !t.done
  )
  return (
    <>
      <Heading title="My dashboard" sub={longDate() + ' · Nepal time'}>
        <Link to="/workspace" className="primary">
          <PanelsTopLeft /> Open workspace
        </Link>
      </Heading>
      <Metrics
        rows={[
          [
            'Profile views · 30d',
            traffic ? count(traffic.rows.filter((v) => v.kind === 'profile')) : null,
            '/views',
            Eye,
          ],
          ['Applications', applications.length, sentApps, FileText],
          ['Invitations', invitations.length, invites, Mail],
        ]}
      />
      <div className="portalGrid">
        <div className="stack">
          {companies.length > 0 && (
            <Panel title="My companies" to="/companies">
              {companies.map((c) => (
                <Line
                  key={c.id}
                  icon={<Emblem s={c} />}
                  title={c.name}
                  sub={
                    plural(c.open_count, 'open job') +
                    ' · ' +
                    plural(c.applicants, 'pending application')
                  }
                  to={'/companies/' + c.id}
                  after={<ChevronRight />}
                />
              ))}
            </Panel>
          )}
          <MyTeams traffic={traffic} />
          <ConnectionsPanel
            title="Invitations to review"
            rows={invitations}
            to={invites}
            empty="No team invitations waiting for a reply."
          />
        </div>
        <div className="stack">
          <Panel title="My schedule" to="/schedule" link="Calendar">
            {upcoming.slice(0, 5).map((t) => (
              <AgendaRow key={[t.personal, t.meeting, t.id].join('-')} item={t} />
            ))}
            {!upcoming.length && <Quiet>No open tasks or upcoming meetings.</Quiet>}
            <Link className="panelAction smallLink" to="/schedule?add=yes">
              <Plus />
              Add a to-do
            </Link>
          </Panel>
          <ConnectionsPanel
            title="My applications"
            rows={applications}
            to={sentApps}
            empty="Your role applications will appear here."
          />
          <ConnectionsPanel
            title="Mentors & investors"
            to="/requests"
            rows={experts}
            empty="Request a mentor session or introduce your startup to an investor."
          />
        </div>
      </div>
    </>
  )
}
function AdvisorDashboard({ meetings, completed }) {
  const { me, connections } = useApp(),
    mentor = me.role === 'mentor',
    feedback = useData(mentor ? '/people/' + me.id : null),
    watch = useData(mentor ? null : '/startups?watch=yes&limit=100')
  const [edit, show] = useState(false)
  const kind = mentor ? 'mentoring' : 'investment',
    link = '/requests?type=' + kind,
    rows = connections.filter((c) => c.kind === kind),
    pending = rows.filter((c) => c.status === 'pending' && c.recipient_id === me.id),
    active = rows.filter((c) => c.status === 'accepted')
  return (
    <>
      <Heading title={'Namaste, ' + me.name.split(' ')[0] + '!'} sub={longDate() + ' · Nepal time'}>
        {mentor ? (
          <button onClick={() => show(true)}>
            <Clock />
            Edit availability
          </button>
        ) : (
          <Link className="primary" to="/startups">
            <Compass /> Discover startups
          </Link>
        )}
      </Heading>
      <Metrics
        rows={
          mentor
            ? [
                ['New requests', pending.length, link, Inbox],
                ['Scheduled', meetings.length, '/schedule', CalendarDays],
                ['Completed', completed, '/schedule', SquareCheckBig],
              ]
            : [
                ['New introductions', pending.length, link, Inbox],
                ['Active deals', active.length, link, ChartColumn],
                ['Watching', watch.data?.length, '/startups?watch=yes', Bookmark],
              ]
        }
      />
      {mentor && (
        <Link className="card pad ratingPanel" to="/profile?tab=overview#mentor-reviews">
          <div>
            <b>Mentor rating</b>
            <span>
              {feedback.data?.review_count ? feedback.data.rating + ' / 5' : 'No ratings yet'}
            </span>
          </div>
          <div className="mentorStars">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                fill={n <= Math.round(Number(feedback.data?.rating)) ? 'currentColor' : 'none'}
              />
            ))}
          </div>
          <div>
            {feedback.data?.review_count > 0 ? (
              <>
                <b>{plural(feedback.data.review_count, 'rating')}</b>
                <small>{feedback.data.reviews[0]?.note || 'See all feedback'}</small>
              </>
            ) : (
              <small>Member feedback will appear here.</small>
            )}
          </div>
          <b className="accent">View profile →</b>
        </Link>
      )}
      <div className="portalGrid">
        <div className="stack">
          <ConnectionsPanel
            title={mentor ? 'Session requests' : 'Founder introductions'}
            rows={pending}
            to={link}
            empty={
              mentor
                ? 'New requests from founders will appear here.'
                : 'No introductions waiting for a reply.'
            }
            requests
          />
          <ConnectionsPanel
            title={mentor ? 'Active mentoring' : 'Deal pipeline'}
            rows={active}
            to={link}
            empty={
              mentor
                ? 'Accepted mentoring requests appear here.'
                : 'Accepted introductions appear here.'
            }
          />
        </div>
        <div className="stack">
          {mentor ? (
            <>
              <Panel title="Upcoming sessions" to="/schedule" link="Calendar">
                {meetings.length ? (
                  meetings.slice(0, 5).map((m) => (
                    <Line
                      key={m.id}
                      icon={<span className="dateCard">{shortDate(dateInNepal(m.starts_at))}</span>}
                      to={'/messages/' + m.connection_id}
                      title={m.counterpart}
                      sub={m.name}
                      after={
                        <span className="smallLink">
                          <MessageCircle />
                          Chat
                        </span>
                      }
                    >
                      <small>{fmt(m.starts_at)} NPT</small>
                    </Line>
                  ))
                ) : (
                  <Quiet>No confirmed sessions yet.</Quiet>
                )}
              </Panel>
              <Panel
                title="Availability"
                extra={
                  <button className="smallLink" onClick={() => show(true)}>
                    Edit
                  </button>
                }
              >
                <div className="quiet">
                  <span className={'chip ' + (me.available ? 'done' : '')}>
                    {me.available ? 'Open for requests' : 'Unavailable'}
                  </span>
                  <p>
                    {[me.details?.sessionMode, me.details?.duration, me.focus]
                      .filter(Boolean)
                      .join(' · ') || 'Add the topics you can help with.'}
                  </p>
                </div>
              </Panel>
            </>
          ) : (
            <Panel title="Watchlist" to="/startups?watch=yes">
              <Result state={watch} empty="Bookmark a startup to follow it here.">
                {(list) =>
                  list
                    .slice(0, 5)
                    .map((s) => (
                      <Line
                        key={s.id}
                        title={s.name}
                        sub={s.category + ' · ' + s.stage}
                        icon={<Emblem s={s} />}
                        after={<Eye />}
                        to={'/startup/' + s.id}
                      />
                    ))
                }
              </Result>
              <Link className="smallLink panelAction" to="/startups">
                <Rocket /> Browse startups
              </Link>
            </Panel>
          )}
        </div>
      </div>
      {edit && <EditProfile start="Mentoring" close={() => show(false)} />}
    </>
  )
}
export function Dashboard() {
  const { me } = useApp(),
    visits = useData('/views/summary'),
    meetings = useData('/meetings')
  const scheduled = (meetings.data || []).filter(
    (t) => t.status === 'confirmed' && Date.parse(t.starts_at) >= Date.now()
  )
  const [period, set] = useState(30)
  return (
    <div className="stack portal">
      {me.role === 'general' ? (
        <FounderDashboard traffic={visits.data} meetings={scheduled} />
      ) : (
        <AdvisorDashboard
          meetings={scheduled}
          completed={meetings.data?.filter((t) => t.status === 'completed').length || 0}
        />
      )}
      <div className="row between">
        <h2>
          <Link className="row" to="/views">
            Profile activity <ChevronRight />
          </Link>
        </h2>
        <Period period={period} set={set} />
      </div>
      <Result state={visits}>
        {(data) => <Traffic data={data} source="profile" period={period} compact />}
      </Result>
    </div>
  )
}
