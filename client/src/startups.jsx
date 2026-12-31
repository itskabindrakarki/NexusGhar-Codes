import { MentorScore, Emblem, plural, Panel, Line } from './parts'
import { useState, useEffect } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  Plus,
  Eye,
  Settings2,
  Archive,
  Pencil,
  TrendingUp,
  GraduationCap,
  ChevronLeft,
  SlidersHorizontal,
  Lock,
  Search,
  BriefcaseBusiness,
  Lightbulb,
  Target,
  ArrowDown,
  Globe2,
  Layers,
  HandCoins,
  ChevronRight,
  PanelsTopLeft,
  Clock,
  Rocket,
  MessageCircle,
  Compass,
  FileText,
  Mail,
  MapPin,
  Users,
} from 'lucide-react'
import {
  useApp,
  call,
  useData,
  Result,
  Modal,
  Form,
  Action,
  Save,
  Name,
  Heading,
  Avatar,
  Pager,
  Filter,
  npr,
} from './ui'
import { Composer, Post } from './social'
export { Workspace } from './workspace'
const kinds = ['Co-founder', 'Team member', 'Employee', 'Project contributor'],
  pays = ['Paid', 'Equity only', 'Pay + equity']
export { Editor } from './editor'
function Request({ kind, target, startup, opening, job, close }) {
  const { run } = useApp(),
    mine = useData(!startup ? '/startups?mine=yes' : null)
  const [sid, set] = useState(startup || '')
  const s = useData(sid && kind === 'invitation' ? '/startups/' + sid : null)
  const options =
    mine.data?.filter((s) => !s.teammate && !s.archived && (kind !== 'investment' || s.funding)) ||
    []
  return (
    <Modal
      title={
        {
          investment: 'Investment interest',
          mentoring: 'Request mentoring',
          invitation: 'Invite to a role',
          application: job ? 'Apply for this job' : 'Apply for this role',
          access: 'Request solution access',
        }[kind]
      }
      close={close}
    >
      {!startup && (
        <Filter
          label="Your startup"
          options={options.map((o) => [o.id, o.name])}
          change={set}
          value={sid}
          placeholder="Select an eligible startup"
        />
      )}
      {!startup && mine.data && !options.length && (
        <p>
          {kind === 'investment'
            ? 'Enable fundraising on an approved founder account.'
            : 'Create or restore a startup first.'}{' '}
          <Link className="accent" to="/mine">
            My startups
          </Link>
        </p>
      )}
      {kind === 'investment' && (
        <p>Share an introduction and optional NPR range. This is a nonbinding conversation.</p>
      )}
      {kind === 'invitation' && s.data && !s.data.openings.some((o) => o.open) && (
        <Link className="accent" to={'/startup/' + sid}>
          Post an open role on this startup first.
        </Link>
      )}
      {sid && (kind !== 'invitation' || s.data?.openings.some((o) => o.open)) && (
        <Form
          key={sid}
          fields={[
            ...(kind === 'invitation'
              ? [
                  [
                    'opening',
                    'Open role',
                    s.data.openings
                      .filter((x) => x.open)
                      .map((o) => [o.id, o.title + ' · ' + o.terms]),
                  ],
                ]
              : []),
            [
              'note',
              kind === 'application' ? 'Your skills, portfolio and availability' : 'Message',
              'area',
            ],
          ]}
          submit={job ? 'Send application' : 'Send request'}
          save={(v) =>
            run(
              '/connections',
              'post',
              {
                kind,
                target,
                startup: +sid,
                opening: opening || +v.opening || undefined,
                note: v.note,
              },
              'Sent. Track it in Requests.',
              close
            )
          }
        />
      )}
    </Modal>
  )
}
export function Reach({ p }) {
  const { me } = useApp(),
    [show, set] = useState(false)
  if (me.role !== 'general' || p.id === me.id || !p.available) return null
  const kind = { general: 'invitation', mentor: 'mentoring', investor: 'investment' }[p.role]
  return (
    <>
      <button className="primary" onClick={() => set(true)}>
        {p.role === 'mentor'
          ? 'Request session'
          : p.role === 'investor'
            ? 'Introduce startup'
            : 'Invite'}
      </button>
      {show && <Request kind={kind} target={p.id} close={() => set(false)} />}
    </>
  )
}
function Directory({ type, mine = false }) {
  const { categories, me, connections } = useApp(),
    [posting, setPosting] = useState(false),
    [params, set] = useSearchParams(),
    [show, toggle] = useState(false)
  const get = (k) => params.get(k) || '',
    offset = +get('offset') || 0
  function change(k, v) {
    const next = new URLSearchParams(params)
    if (k === 'show' && v === 'paid' && get('pay') === 'Equity only') next.delete('pay')
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'offset') next.delete('offset')
    set(next, { replace: true })
  }
  const field = (k, label, options, ph) => (
    <Filter
      label={label}
      value={get(k)}
      change={(v) => change(k, v)}
      options={options}
      placeholder={ph}
    />
  )
  const people = ['member', 'mentor', 'investor'].includes(type),
    jobs = type === 'opening',
    general = me.role === 'general',
    startup = type === 'startup'
  const qs = new URLSearchParams(params)
  if (people) qs.set('role', type === 'member' ? 'general' : type)
  if (mine) {
    qs.set('mine', 'yes')
    if (get('post') === 'yes') qs.set('owner', me.id)
  }
  const rows = useData((people ? '/people' : jobs ? '/openings' : '/startups') + '?' + qs)
  const draft = useData(mine ? '/my-draft' : null)
  const own = useData(type === 'member' ? '/startups?mine=yes' : null)
  const title =
    startup && get('watch') === 'yes'
      ? 'Watchlist'
      : mine
        ? 'My startups'
        : {
            startup: 'Explore startups',
            member: 'Find members',
            mentor: 'Mentors',
            investor: 'Investors',
            opening: 'Opportunities',
          }[type]
  const interests = [
    ...(jobs || type === 'member' ? [['mine', 'My interests']] : []),
    ...categories.map((k) => [
      k,
      k +
        (own.data?.some((s) => s.owner_id === me.id && s.category === k) ? ' · your industry' : ''),
    ]),
  ]
  return (
    <div className="stack directory">
      <Heading
        title={title}
        sub={
          jobs
            ? general
              ? 'Explore paid jobs and startup roles in Nepal.'
              : 'Explore open roles and the skills teams need. Apply from a general user profile.'
            : people
              ? type === 'mentor'
                ? 'Ask for guidance on a specific challenge.'
                : type === 'investor'
                  ? 'Explore investors by expertise and industry.'
                  : 'Find teammates by their skills, interests and location.'
              : me.role === 'investor'
                ? 'Startups raising capital and your active connections.'
                : mine
                  ? get('post') === 'yes'
                    ? 'Choose a startup you own, then select Post a role.'
                    : 'Manage your own startups and open the teams you’ve joined.'
                  : 'Browse teams across Nepal and see who’s hiring.'
        }
      >
        {general && startup && !mine && (
          <Link to="/mine" className="btn">
            <Rocket />
            My startups
          </Link>
        )}
        {people && (
          <Link to="/messages" className="btn">
            <MessageCircle />
            Messages
          </Link>
        )}
        {jobs && general && (
          <button className="primary" onClick={() => setPosting(true)}>
            <Plus /> Post a job or role
          </button>
        )}
      </Heading>
      {posting && <PostingChoice close={() => setPosting(false)} />}
      {jobs && general && (
        <nav className="opportunityTabs" aria-label="My opportunities">
          <Link to="/opportunities" aria-current="page">
            <Compass />
            Explore
          </Link>
          <Link to="/requests?type=application&dir=Sent">
            <FileText />
            Applied{' '}
            <span>
              {connections.filter((c) => c.kind === 'application' && c.sender_id === me.id).length}
            </span>
          </Link>
          <Link to="/requests?type=invitation&dir=Received">
            <Mail />
            Invitations{' '}
            <span>
              {
                connections.filter((c) => c.kind === 'invitation' && c.recipient_id === me.id)
                  .length
              }
            </span>
          </Link>
        </nav>
      )}
      {mine && draft.data?.draft && (
        <Link className="card pad row between" to="/create">
          <b>Private draft · {draft.data.draft.name || 'Untitled'}</b>
          <span className="smallLink">
            Resume draft <ChevronRight />
          </span>
        </Link>
      )}
      {mine ? null : !jobs ? (
        <>
          <div className="finder">
            <label>
              <Search />
              <input
                type="search"
                value={get('q')}
                onChange={(e) => change('q', e.target.value)}
                aria-label="Search"
                placeholder={
                  people ? 'Search by name, skill or city' : 'Search startups, roles or skills'
                }
              />
            </label>
            <select
              aria-label={startup ? 'Industry' : 'Interests'}
              value={get(startup ? 'category' : 'interest')}
              onChange={(e) => change(startup ? 'category' : 'interest', e.target.value)}
            >
              <option value="">{startup ? 'All industries' : 'All interests'}</option>
              {interests.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          {startup && general && !mine && (
            <div className="row between hiring">
              <label className="row">
                <input
                  type="checkbox"
                  checked={get('hiring') === 'yes'}
                  onChange={(e) => change('hiring', e.target.checked ? 'yes' : '')}
                />
                Only roles I can join
              </label>
              <small>
                {rows.data && plural(rows.data.length, 'startup')}
                {rows.data?.length === 20 ? ' on this page' : ''}
              </small>
            </div>
          )}
          {startup && get('watch') === 'yes' && (
            <Link className="smallLink" to="/startups">
              Browse all startups
            </Link>
          )}
        </>
      ) : (
        <section className="card pad stack jobFilters">
          <div className="opportunityKinds" role="group" aria-label="Browse opportunities">
            {[
              ['', 'All opportunities'],
              ['paid', 'Paid jobs'],
              ['startup', 'Startup roles'],
            ].map(([key, label]) => (
              <button
                key={key}
                aria-pressed={get('show') === key}
                onClick={() => change('show', key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="row between">
            <button className="plain" aria-expanded={show} onClick={() => toggle(!show)}>
              <SlidersHorizontal />
              Filters
            </button>
            {params.size > 0 ? (
              <button className="plain accent" onClick={() => set({})}>
                Clear filters
              </button>
            ) : (
              <small>
                {startup
                  ? 'Search and industry'
                  : jobs
                    ? 'Search, role, pay & interests'
                    : 'Search & interests'}
              </small>
            )}
          </div>
          <div className={'filters ' + (show ? 'expanded' : '')}>
            {field(
              'q',
              'Search',
              null,
              people ? 'Name, skill or city' : jobs ? 'Role or skill' : 'Name, stage or city'
            )}
            {jobs && (
              <>
                {field('kind', 'Role type', kinds)}
                {field(
                  'pay',
                  'Compensation',
                  get('show') === 'paid' ? pays.filter((x) => x !== 'Equity only') : pays
                )}
              </>
            )}
            {startup
              ? field('category', 'Industry', categories)
              : field('interest', 'Interests', interests, 'Any interest')}
          </div>
          {get('interest') && (
            <small>
              Interest ·{' '}
              {get('interest') === 'mine'
                ? me.interests.join(', ') || 'Add your interests in Profile'
                : get('interest')}
            </small>
          )}
        </section>
      )}
      <Result
        state={rows}
        empty={
          mine ? (
            <div className="stack">
              <b>No startups here yet.</b>{' '}
              <Link className="accent" to="/create">
                Create your first startup
              </Link>
            </div>
          ) : (
            'No matching ' +
            (jobs ? 'roles' : startup ? 'startups' : 'profiles') +
            '. Try other filters.'
          )
        }
      >
        {(list) => (
          <div className={mine ? 'stack' : 'grid2'}>
            {list.map((p) =>
              startup ? (
                mine ? (
                  <MyStartup key={p.id} s={p} />
                ) : (
                  <StartupTile key={p.id} s={p} />
                )
              ) : jobs ? (
                <Opening key={p.id} o={p} />
              ) : (
                <article key={p.id} className="card pad stack personTile">
                  <div className="row between tileHeading">
                    <Name p={p} />
                    <Save kind="person" id={p.id} />
                  </div>
                  {p.role === 'mentor' && <MentorScore person={p} />}
                  <div className="row">
                    {p.skills.map((k) => (
                      <b className="chip" key={k}>
                        {k}
                      </b>
                    ))}
                  </div>
                  <p>{p.bio || p.focus}</p>
                  <small>
                    {p.interests.join(' · ')} {p.hours ? ` · ${p.hours} h/week` : ''}
                  </small>
                  <div className="row">
                    <Link className="btn" to={'/people/' + p.id}>
                      View profile
                    </Link>
                    <Reach p={p} />
                  </div>
                </article>
              )
            )}
          </div>
        )}
      </Result>
      <Pager offset={offset} size={rows.data?.length} change={(v) => change('offset', v)} />
    </div>
  )
}
export function People({ type }) {
  return <Directory type={type} />
}
export function Projects({ mine }) {
  return <Directory type="startup" mine={mine} />
}
export function Openings() {
  return <Directory type="opening" />
}
function PostingChoice({ close }) {
  const { me, work } = useApp()
  const employers = useData('/companies')
  const eligible = work.data?.teams.filter((s) => s.owner_id === me.id && s.can_post) || []
  return (
    <Modal title="Who’s hiring?" close={close}>
      <p>Choose a business to attach to your opening.</p>
      <div className="employerList">
        <Result state={employers} empty={null}>
          {(items) =>
            items
              .filter((c) => !c.archived)
              .map((c) => (
                <Link key={c.id} to={'/companies/' + c.id + '?post=yes'}>
                  <Emblem s={c} />
                  <span>
                    <b>{c.name}</b>
                    <small>Company · Post a paid job</small>
                  </span>
                  <ChevronRight />
                </Link>
              ))
          }
        </Result>
        {eligible.map((s) => (
          <Link key={s.id} to={'/startup/' + s.id + '?post=yes'}>
            <Emblem s={s} />
            <span>
              <b>{s.name}</b>
              <small>Startup · Post a role</small>
            </span>
            <ChevronRight />
          </Link>
        ))}
      </div>
      <div className="row">
        <Link className="primary" to="/companies/new?post=yes">
          <Plus />
          Add company
        </Link>
        <Link className="btn" to="/create">
          <Rocket />
          Create startup
        </Link>
      </div>
    </Modal>
  )
}
function MyStartup({ s }) {
  const [params] = useSearchParams(),
    posting = params.get('post') === 'yes'
  const { me } = useApp(),
    own = s.owner_id === me.id
  return (
    <article className="card pad stack mineTile">
      <div className="row tileHeading">
        <Emblem s={s} size={49} />
        <div className="lineInfo">
          <h2>{s.name}</h2>
          <small>
            {s.category} · {s.stage} · {s.city}
          </small>
        </div>
        <span className={'chip ' + (own ? 'done' : '')}>
          {s.archived ? 'Archived' : own ? 'Founder' : 'Team member'}
        </span>
      </div>
      <p>{s.summary}</p>
      <div className="row">
        {own && !s.archived && (
          <>
            {posting ? (
              <Link className="primary" to={'/startup/' + s.id + '?post=yes'}>
                <Plus />
                Post a role
              </Link>
            ) : (
              <Link className="primary" to={'/startup/' + s.id}>
                <Settings2 />
                Manage startup
              </Link>
            )}
            <Link className="btn" to="/members">
              <Users />
              Find members
            </Link>
          </>
        )}
        {!s.archived && (
          <Link className={own ? 'btn' : 'primary'} to={'/workspace/' + s.id}>
            <PanelsTopLeft />
            Open workspace
          </Link>
        )}
        <Link className="smallLink" to={'/startup/' + s.id + (own ? '?page=public' : '')}>
          <Eye />
          Startup page
        </Link>
        {own && (
          <Action
            className="archiveStartup"
            to={'/startups/' + s.id + '/archive'}
            body={{ archived: !s.archived }}
            confirm={
              s.archived
                ? 'Restore this startup?'
                : 'Archive this startup? This closes active connections and fundraising.'
            }
          >
            <Archive />
            {s.archived ? 'Restore' : 'Archive'}
          </Action>
        )}
      </div>
    </article>
  )
}
export function StartupTile({ s }) {
  const { me } = useApp(),
    own = me.role === 'general' && s.owner_id === me.id
  return (
    <article className="card pad stack startupTile">
      <div className="row tileHeading">
        <Emblem s={s} size={49} />
        <div className="lineInfo">
          <h2>
            <Link to={'/startup/' + s.id}>{s.name}</Link>
          </h2>
          <small>
            {s.category} · {s.city}
          </small>
        </div>
        <Save kind="startup" id={s.id} />
      </div>
      <div className="row">
        <span className="chip">{s.archived ? 'Archived' : s.stage}</span>
        {(own || s.teammate) && (
          <span className="chip done">{own ? 'Founder' : 'Team member'}</span>
        )}
        {s.visibility !== 'public' && (
          <span className="chip pending">
            {s.visibility === 'invite' ? 'Invite only' : 'Private'}
          </span>
        )}
      </div>
      <p>{s.summary}</p>
      {(s.funding || s.percent != null) && (
        <small>
          {[
            s.funding ? 'Raising ' + npr(s.goal) : '',
            s.percent != null ? s.percent + '% of milestones complete' : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </small>
      )}
      <div className="rolePreviews">
        {!s.archived && (
          <>
            <b>
              <BriefcaseBusiness /> Open roles{' '}
              <span>{s.open_count ?? s.openings?.filter((o) => o.open).length ?? 0}</span>
            </b>
            {(s.role_preview || s.openings?.filter((o) => o.open).slice(0, 3) || []).map((o) => (
              <Link key={o.id} to={'/startup/' + s.id + '#role-' + o.id}>
                <span>
                  <strong>{o.title}</strong>
                  <small>
                    {o.kind} · {o.pay} · {o.location}
                  </small>
                </span>
                <ChevronRight />
              </Link>
            ))}
          </>
        )}
      </div>
      <div className="row">
        <Link className="btn" to={'/startup/' + s.id}>
          View startup
        </Link>
        {own && !s.archived && (
          <Link className="smallLink" to="/members">
            <Users />
            Find members
          </Link>
        )}
        {(own || s.teammate) && !s.archived && (
          <Link className="smallLink" to={'/workspace/' + s.id}>
            <PanelsTopLeft />
            Workspace
          </Link>
        )}
      </div>
    </article>
  )
}
export function Opening({ o, owner, member }) {
  const employerPath = (o.is_company ? '/companies/' : '/startup/') + o.startup_id
  const employerName = o.is_company ? 'View company' : 'View startup'
  const { me } = useApp(),
    [apply, set] = useState(false)
  return (
    <section className="pad card stack jobTile" id={'role-' + o.id}>
      {o.name && (
        <div className="row tileHeading">
          <Emblem s={{ ...o, id: o.startup_id }} size={44} />
          <Link className="lineInfo" to={employerPath}>
            <strong>{o.name}</strong>
            <small>
              {o.category} · {o.city}
            </small>
          </Link>
          <Save kind="opening" id={o.id} />
        </div>
      )}
      <h3>{o.title}</h3>
      <div className="row">
        <span className="chip">{o.is_company ? 'Company job' : o.kind}</span>
        <span className={'chip ' + (o.pay === 'Equity only' ? 'pending' : 'done')}>{o.pay}</span>
      </div>
      <small className="row">
        <MapPin />
        {o.location} <Clock />
        {o.hours} hours/week
      </small>
      <b>{o.terms}</b>
      <p>{o.description}</p>
      {owner ? (
        <Action
          to={'/openings/' + o.id}
          method="patch"
          body={{ open: !o.open }}
          confirm={o.open ? 'Close this opening and pending applications?' : null}
        >
          {o.open ? 'Close opening' : o.is_company ? 'Reopen job' : 'Reopen role'}
        </Action>
      ) : me.role !== 'general' ? (
        <div className="row">
          {o.name && (
            <Link className="btn" to={employerPath}>
              {employerName}
            </Link>
          )}
          {!o.name && o.open && <Save kind="opening" id={o.id} />}
        </div>
      ) : (
        !member && (
          <div className="row">
            {o.name && (
              <Link className="smallLink" to={employerPath}>
                {employerName}
              </Link>
            )}
            {o.applied ? (
              <Link
                className="btn"
                to={'/requests?type=application&dir=Sent&startup=' + o.startup_id}
              >
                View application
              </Link>
            ) : (
              <button className="primary" onClick={() => set(true)}>
                Apply
              </button>
            )}
            {!o.name && <Save kind="opening" id={o.id} />}
          </div>
        )
      )}
      {apply && (
        <Request
          kind="application"
          startup={o.startup_id}
          opening={o.id}
          job={o.is_company}
          close={() => set(false)}
        />
      )}
    </section>
  )
}
function StartupUpdates({ venture, owner }) {
  const [offset, page] = useState(0)
  const [open, setOpen] = useState(false)
  const rows = useData('/posts?startup=' + venture.id + '&offset=' + offset)
  if (!owner && !offset && rows.data?.length === 0) return null
  return (
    <section aria-label="Startup updates" className="stack ventureUpdates">
      <div className="row between">
        <h2>Startup updates</h2>
        {owner && <button onClick={() => setOpen(true)}>Share update</button>}
      </div>
      <Result
        state={rows}
        empty={
          offset ? 'No more updates.' : 'Share your first milestone with this startup’s audience.'
        }
      >
        {(list) => list.map((p) => <Post key={p.id} post={p} inStartup />)}
      </Result>
      <Pager offset={offset} size={rows.data?.length} change={page} />
      {open && (
        <Composer venture={venture} close={() => setOpen(false)} onPublish={() => page(0)} />
      )}
    </section>
  )
}
function VentureStory({ s, member, owner, set, path }) {
  const { me } = useApp()
  const count = s.openings.filter((o) => o.open).length
  const restricted = s.visibility !== 'public'
  return (
    <div className="ventureStory">
      <header className="ventureBanner">
        <Emblem s={s} size={76} />
        <div>
          <div className="ventureOverline">{s.category}</div>
          <h1>{s.name}</h1>
          <div className="ventureFacts">
            <span>
              <MapPin />
              {s.city}
            </span>
            <span>
              <Layers />
              {s.stage}
            </span>
            <span>
              {restricted ? <Lock /> : <Globe2 />}
              {s.archived
                ? 'Archived'
                : s.visibility === 'invite'
                  ? 'Invite only'
                  : restricted
                    ? 'Private'
                    : 'Public'}
            </span>
          </div>
        </div>
        <Save kind="startup" id={s.id} />
      </header>
      <div className="ventureColumns">
        <article className="card ventureCopy">
          <section>
            <h2>Summary</h2>
            <p>{s.summary}</p>
          </section>
          {s.problem && (
            <section>
              <h2>
                <span className="storySymbol problem">
                  <Target />
                </span>
                Customer problem
              </h2>
              <p>{s.problem}</p>
            </section>
          )}
          <section>
            <h2>
              <span className={'storySymbol' + (s.solution ? '' : ' locked')}>
                {s.solution ? <Lightbulb /> : <Lock />}
              </span>
              Solution
            </h2>
            {s.solution ? (
              <p>{s.solution}</p>
            ) : (
              <div className="protectedPitch">
                <p>
                  The founder keeps the problem and solution private. Request access to read the
                  details.
                </p>
                {s.access_pending ? (
                  <Link className="btn" to={'/requests?tab=sent&type=access&startup=' + s.id}>
                    View pending request
                  </Link>
                ) : (
                  <button className="primary" onClick={() => set('access')}>
                    <Lock />
                    Request solution access
                  </button>
                )}
              </div>
            )}
          </section>
        </article>
        <aside className="ventureAside">
          <section className="card ventureContact">
            <h3>Founder</h3>
            <Link to={'/people/' + s.owner_id} className="ventureFounder">
              <Avatar p={s.owner} />
              <b>{s.owner.name}</b>
              <ChevronRight />
            </Link>
            {!owner && (
              <Link className="btn" to={'/messages/p' + s.owner_id}>
                <MessageCircle />
                Message founder
              </Link>
            )}
            {member && !s.archived && (
              <Link className="btn primary" to={'/workspace/' + s.id}>
                <PanelsTopLeft />
                Open workspace
              </Link>
            )}
            {owner && (
              <>
                {!s.archived && (
                  <Link className="btn" to={'/edit/' + s.id}>
                    Edit startup
                  </Link>
                )}
                <Action
                  to={path + '/archive'}
                  body={{ archived: !s.archived }}
                  confirm="This resets sharing and fundraising. Continue?"
                >
                  {s.archived ? 'Restore' : 'Archive'}
                </Action>
              </>
            )}
          </section>
          {s.funding && (
            <section className="card ventureFunding">
              <h3>
                <HandCoins />
                Funding target
              </h3>
              <strong>{npr(s.goal)}</strong>
              {me.role === 'investor' && (
                <button className="primary" onClick={() => set('investment')}>
                  Interested in investing
                </button>
              )}
            </section>
          )}
          {!s.archived && count > 0 && (
            <a className="card ventureJump" href="#open-roles">
              <BriefcaseBusiness />
              {plural(count, 'open role')}
              <ArrowDown />
            </a>
          )}
        </aside>
      </div>
    </div>
  )
}
export function Project() {
  const { id } = useParams(),
    { me, run } = useApp(),
    path = '/startups/' + id,
    state = useData(path),
    [modal, set] = useState(''),
    close = () => set('')
  const [params] = useSearchParams()
  const managing =
    state.data?.owner_id === me.id && !state.data?.archived && params.get('page') !== 'public'
  const teamState = useData(managing ? path + '/workspace' : null)
  useEffect(() => {
    if (
      managing &&
      params.get('post') === 'yes' &&
      state.data.visibility !== 'invite' &&
      state.data.audience.includes('general')
    )
      set('role')
  }, [managing, params])
  useEffect(() => {
    if (state.data && /^#role-\d+$/.test(location.hash))
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [!!state.data])
  useEffect(() => {
    call('/visits', 'post', { kind: 'startup', target: +id }).catch(() => {})
  }, [id])
  return (
    <Result state={state}>
      {(s) => {
        const owner = me.role === 'general' && me.id === s.owner_id,
          member = owner || s.teammate
        return (
          <div className="stack">
            {managing ? (
              <>
                <Link className="smallLink" to="/mine">
                  <ChevronLeft />
                  My startups
                </Link>
                <section className="card pad stack mineTile">
                  <div className="row tileHeading">
                    <Emblem s={s} size={60} />
                    <div className="lineInfo">
                      <h1>{s.name}</h1>
                      <small>
                        {s.category} · {s.stage} · {s.city}
                      </small>
                    </div>
                    <span className="chip done">Founder</span>
                  </div>
                  <p>{s.summary}</p>
                  <div className="row">
                    <span className="chip">{s.visibility}</span>
                    {s.audience.includes('mentor') && <span className="chip">Find a mentor</span>}
                    {s.funding && <span className="chip done">Raising {npr(s.goal)}</span>}
                    {s.audience.includes('general') && (
                      <span className="chip">Find team members</span>
                    )}
                  </div>
                  <div className="row">
                    <Link className="primary" to={'/workspace/' + s.id}>
                      <PanelsTopLeft />
                      Open workspace
                    </Link>
                    <Link className="btn" to={'/views?startup=' + s.id}>
                      <Eye />
                      Views
                    </Link>
                    {s.visibility !== 'invite' && s.audience.includes('general') && (
                      <button onClick={() => set('role')}>
                        <Plus />
                        Post a role
                      </button>
                    )}
                    <Link className="btn" to={'/edit/' + s.id}>
                      <Pencil />
                      Edit startup
                    </Link>
                    <Link className="smallLink" to="?page=public">
                      <Eye />
                      View page
                    </Link>
                    <Action
                      className="archiveStartup"
                      to={path + '/archive'}
                      body={{ archived: true }}
                      confirm="Archive this startup? This ends sharing and fundraising."
                    >
                      <Archive />
                      Archive
                    </Action>
                  </div>
                </section>
                <h2>Grow your startup</h2>
                <div className="growthLinks">
                  {[
                    ['Find a mentor', 'Get advice on your next step.', '/mentors', GraduationCap],
                    ['Meet investors', 'Share a private introduction.', '/investors', TrendingUp],
                    [
                      'Find members',
                      plural(s.openings.filter((o) => o.open).length, 'open role') +
                        ' · Explore profiles.',
                      '/members',
                      Users,
                    ],
                  ].map(([label, sub, to, Icon]) => (
                    <Link className="card pad" key={label} to={to}>
                      <Icon />
                      <h3>{label}</h3>
                      <small>{sub}</small>
                    </Link>
                  ))}
                </div>
                <Panel title="My team" to="/members" link="Find members">
                  <Result state={teamState}>
                    {({ team }) =>
                      team.map((p) => (
                        <Line key={p.id} title={p.name} sub={p.title} to={'/people/' + p.id} />
                      ))
                    }
                  </Result>
                  <Link
                    className="smallLink panelAction"
                    to={'/requests?type=application&dir=Received&startup=' + s.id}
                  >
                    Review applicants
                  </Link>
                </Panel>
              </>
            ) : (
              <>
                <Link className="smallLink" to={owner ? '/startup/' + s.id : '/startups'}>
                  <ChevronLeft />
                  {owner ? 'Manage startup' : 'Explore startups'}
                </Link>
                <VentureStory {...{ s, member, owner, set, path }} />
              </>
            )}
            {!s.archived && (
              <>
                <div className="row between" id="open-roles">
                  <h2>Roles</h2>
                  {managing && (s.visibility === 'invite' || !s.audience.includes('general')) && (
                    <Link className="smallLink" to={'/edit/' + s.id}>
                      List this startup for team members to recruit
                    </Link>
                  )}
                  {owner &&
                    !managing &&
                    (s.visibility !== 'invite' && s.audience.includes('general') ? (
                      <>
                        <Link className="btn" to="/members">
                          Find members
                        </Link>
                        <button className="primary" onClick={() => set('role')}>
                          Post a role
                        </button>
                      </>
                    ) : (
                      <Link to={'/edit/' + s.id}>
                        List this startup for general users to recruit →
                      </Link>
                    ))}
                </div>
                <div className="grid2">
                  {s.openings.map((o) => (
                    <Opening key={o.id} {...{ o, owner, member }} />
                  ))}
                </div>
                {!s.openings.length && <p>No roles listed.</p>}
                {s.visibility === 'public' && (
                  <StartupUpdates key={s.id} venture={s} owner={owner} />
                )}
              </>
            )}
            {modal === 'role' ? (
              <Modal title={'Post a role · ' + s.name} close={close}>
                <Form
                  fields={[
                    ['title', 'Role title'],
                    ['kind', 'Role type', kinds],
                    ['pay', 'Compensation', pays],
                    ['terms', 'NPR amount or proposed equity terms'],
                    ['hours', 'Hours per week', 'number', false, { min: 1, max: 80 }],
                    ['location', 'Location or remote'],
                    ['description', 'Work and skills needed', 'area'],
                  ]}
                  submit="Publish role"
                  save={(v) =>
                    run(
                      path + '/openings',
                      'post',
                      { ...v, hours: +v.hours },
                      'Role published',
                      close
                    )
                  }
                />
              </Modal>
            ) : (
              modal && <Request kind={modal} startup={s.id} close={close} />
            )}
          </div>
        )
      }}
    </Result>
  )
}
export { WorkspaceList } from './tasks'
