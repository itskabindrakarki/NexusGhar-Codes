import { MentorScore } from './parts'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams, useLocation } from 'react-router-dom'
import {
  Award,
  BadgeCheck,
  Building2,
  Camera,
  Check,
  ChevronRight,
  Clock3,
  ExternalLink,
  Globe2,
  GraduationCap,
  Image as ImageIcon,
  Languages,
  Lightbulb,
  Link2,
  MapPin,
  MessageSquareText,
  Pencil,
  Plus,
  Rocket,
  ShieldCheck,
  Star,
  Target,
  Trophy,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import {
  useApp,
  call,
  useData,
  Result,
  Modal,
  Action,
  Save,
  Avatar,
  Pager,
  roles,
  trusted,
  SecureImage,
  npr,
} from './ui'
import { Reach, StartupTile } from './startups'
import { Composer, Post } from './social'
import {
  CredentialEditor,
  EditProfile,
  PhotoEditor,
  preferences,
  ReviewPanel,
} from './profile-editor'
import './profile.css'

const sections = {
  overview: ['Overview', UserRound],
  ideas: ['Ideas', Lightbulb],
  posts: ['Posts', MessageSquareText],
  startups: ['Startups', Rocket],
  photos: ['Photos', ImageIcon],
}
function MemberHeader({ p, own, edit, tab, ready }) {
  const info = preferences[p.role],
    mentor = p.role === 'mentor'
  const label = p.has_avatar ? 'Change photo' : 'Add photo'
  const picture = <Avatar p={p} />
  return (
    <section className={'pf-head card' + (own ? '' : ' visiting')}>
      <div className="pf-cover">
        <span className={'pf-status' + (ready && p.available ? '' : ' away')}>
          <i />
          {!ready ? 'Private until approved' : p.available ? info.available : 'Unavailable'}
        </span>
      </div>
      <div className="pf-identity">
        <div className="pf-portrait">
          {own ? (
            <button aria-label={label} title={label} onClick={() => edit({ kind: 'photo' })}>
              {picture}
              <span>
                <Camera />
              </span>
            </button>
          ) : p.has_avatar ? (
            <button aria-label="View profile photo" onClick={() => edit({ kind: 'viewPhoto' })}>
              {picture}
            </button>
          ) : (
            picture
          )}
        </div>
        <div className="pf-bio">
          <div className="pf-name">
            <h1>
              {p.name}
              {trusted(p) && <BadgeCheck className={'badge ' + p.role} aria-label="Approved" />}
            </h1>
            <span className={'pf-role ' + p.role}>{roles[p.role]}</span>
          </div>
          {(p.heading || p.details?.organization) && (
            <p>{[p.heading, p.details?.organization].filter(Boolean).join(' · ')}</p>
          )}
          <div className="pf-meta">
            {p.city && (
              <span>
                <MapPin />
                {p.city}
              </span>
            )}
            {ready && p.followers != null && (
              <button className="networkLink" onClick={() => edit({ kind: 'followers' })}>
                <Users />
                {p.followers} {p.followers === 1 ? 'follower' : 'followers'}
              </button>
            )}
            {ready && p.following_count != null && (
              <button className="networkLink" onClick={() => edit({ kind: 'following' })}>
                {p.following_count} following
              </button>
            )}
            {own && mentor && !!p.review_count && (
              <Link to="?tab=overview#mentor-reviews">
                <Star />
                {p.rating} ({p.review_count})
              </Link>
            )}
          </div>
        </div>
        <div className="pf-actions">
          {own ? (
            <>
              <button className="primary" onClick={() => edit({ kind: 'profile' })}>
                <Pencil /> Edit profile
              </button>
              {ready && (
                <Link className="btn pf-message" to="/messages">
                  <MessageSquareText />
                  Messages
                </Link>
              )}
              <button
                title="Account verification"
                aria-label="Account verification"
                onClick={() => edit({ kind: 'verification' })}
              >
                <ShieldCheck />
                {!trusted(p) && ready && (
                  <span>{p.status === 'pending' ? 'Review pending' : 'Get verified'}</span>
                )}
              </button>
            </>
          ) : (
            <>
              <Action
                className="followButton"
                aria-pressed={p.following}
                to={'/people/' + p.id + '/follow'}
                body={{ on: !p.following }}
                message={p.following ? 'Unfollowed' : 'Following'}
              >
                {p.following ? (
                  <>
                    <Check />
                    Following
                  </>
                ) : (
                  <>
                    <Plus />
                    Follow
                  </>
                )}
              </Action>
              <Save kind="person" id={p.id} />
            </>
          )}
        </div>
      </div>
      {ready && !own && (
        <div className="profileContact">
          <div className="contactButtons">
            <Link className="btn contactChat" to={'/messages/p' + p.id}>
              <MessageSquareText />
              Message
            </Link>
            <Reach p={p} />
          </div>
          {mentor && (
            <div className="contactRating">
              <MentorScore person={p} />
              <button className="ratePerson" onClick={() => edit({ kind: 'rating' })}>
                {p.my_rating ? 'Edit rating' : 'Rate mentor'}
              </button>
            </div>
          )}
        </div>
      )}
      {ready && (
        <nav className="pf-nav" aria-label="Profile sections">
          {Object.entries(sections).map(([key, [title, Icon]]) => (
            <Link key={key} to={'?tab=' + key} aria-current={tab === key ? 'page' : undefined}>
              <Icon />
              {title}
            </Link>
          ))}
        </nav>
      )}
    </section>
  )
}
function Manage({ title, own, edit, start }) {
  return (
    <div className="pf-heading">
      <h2>{title}</h2>
      {own && (
        <button
          className="plain"
          aria-label={'Edit ' + title.toLowerCase()}
          title={'Edit ' + title.toLowerCase()}
          onClick={() => edit({ kind: 'profile', start })}
        >
          <Pencil />
        </button>
      )}
    </div>
  )
}
function Highlights({ p, kind, own, edit }) {
  const [expanded, toggle] = useState(false),
    [selected, select] = useState(null)
  const items = p[kind] || [],
    item = items[selected],
    cert = kind === 'certificates',
    title = cert ? 'Certificates' : 'Achievements',
    Icon = cert ? Award : Trophy
  if (!own && !items.length) return null
  return (
    <section className={'card pf-highlights ' + kind}>
      <div className="pf-heading">
        <h2>{title}</h2>
        {own && (
          <button
            className="plain accent"
            aria-label={'Add ' + (cert ? 'certificate' : 'achievement')}
            onClick={() => edit({ kind })}
          >
            <Plus /> Add
          </button>
        )}
      </div>
      {(expanded ? items : items.slice(0, 2)).map((a, i) => (
        <button key={i} className="pf-entry" onClick={() => select(i)}>
          <span className="pf-medal">
            <Icon />
          </span>
          <span>
            {a.title}
            <small>
              {a.org} · {a.year}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
      {!items.length && (
        <button className="pf-entry blank" onClick={() => edit({ kind })}>
          <span className="pf-medal">
            <Icon />
          </span>
          <span>
            {cert ? 'Add your first certificate' : 'Highlight a milestone'}
            <small>
              {cert
                ? 'Include a course or professional credential.'
                : 'Share an award or project outcome.'}
            </small>
          </span>
        </button>
      )}
      {items.length > 2 && (
        <button className="plain accent" onClick={() => toggle(!expanded)}>
          {expanded ? 'Show less' : 'See all ' + items.length}
        </button>
      )}
      {item && (
        <Modal title={item.title} close={() => select(null)}>
          <h3>
            {item.org} · {item.year}
          </h3>
          {item.description && <p className="body">{item.description}</p>}
          {item.url && (
            <a className="accent" href={item.url} target="_blank" rel="noopener noreferrer">
              Open public link <ExternalLink />
            </a>
          )}
          <small>Provided by the member. Credentials are self-reported.</small>
          {own && (
            <button
              onClick={() => {
                edit({ kind, index: selected })
                select(null)
              }}
            >
              Edit or remove
            </button>
          )}
        </Modal>
      )}
    </section>
  )
}
function InvestmentRange({ d }) {
  const a = d.ticketMin,
    b = d.ticketMax
  return (
    <>
      {a && b
        ? a === b
          ? npr(a)
          : npr(a) + ' – ' + npr(b)
        : a
          ? 'From ' + npr(a)
          : 'Up to ' + npr(b)}
    </>
  )
}
function Bio({ value }) {
  const [full, toggle] = useState(false)
  const long = value.length > 260 || value.split('\n').length > 5
  return (
    <div>
      <p className="body">
        {!full && long
          ? value.split('\n').slice(0, 5).join('\n').slice(0, 250).trimEnd() + '…'
          : value}
      </p>
      {long && (
        <button className="plain accent" aria-expanded={full} onClick={() => toggle(!full)}>
          {full ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  )
}
function Overview({ p, own, edit }) {
  const d = p.details || {},
    info = preferences[p.role],
    mentor = p.role === 'mentor',
    investor = p.role === 'investor'
  const visibleWork = !!(
    p.focus ||
    p.interests.length ||
    (!investor && p.hours) ||
    d.lookingFor?.length ||
    d.workMode ||
    d.stages?.length ||
    d.duration ||
    d.sessionMode ||
    d.investorType ||
    d.ticketMin ||
    d.ticketMax
  )
  const visibleAbout =
    p.bio || d.experience != null || d.education || d.languages?.length || d.website || d.linkedin
  const shared = { own, edit }
  return (
    <>
      {(own || visibleWork || visibleAbout || p.skills.length > 0) && (
        <section className="pf-details card">
          <div className="pf-information">
            {(own || visibleAbout) && (
              <div className="pf-about">
                <Manage {...shared} title="About" start="Basics" />
                {p.bio ? (
                  <Bio value={p.bio} />
                ) : (
                  own && (
                    <button className="pf-hint" onClick={() => edit({ kind: 'profile' })}>
                      Add a short introduction
                    </button>
                  )
                )}
                <div className="pf-facts">
                  {d.experience != null && (
                    <span>
                      <Building2 />
                      {d.experience === 0
                        ? 'Less than a year of experience'
                        : d.experience +
                          ' ' +
                          (d.experience === 1 ? 'year' : 'years') +
                          ' of experience'}
                    </span>
                  )}
                  {!!d.languages?.length && (
                    <span>
                      <Languages />
                      {d.languages.join(', ')}
                    </span>
                  )}
                  {d.education && (
                    <span>
                      <GraduationCap />
                      {d.education}
                    </span>
                  )}
                </div>
                {(d.website || d.linkedin) && (
                  <div className="pf-links">
                    {d.website && (
                      <a href={d.website} target="_blank" rel="noopener noreferrer">
                        <Globe2 />
                        {p.role === 'general' ? 'Portfolio' : 'Website'}
                        <ExternalLink />
                      </a>
                    )}
                    {d.linkedin && (
                      <a href={d.linkedin} target="_blank" rel="noopener noreferrer">
                        <Link2 /> LinkedIn <ExternalLink />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
            {(own || visibleWork) && (
              <div className="pf-work">
                <Manage {...shared} title={info.title} start={info.tab} />
                {p.focus && <p className="body">{p.focus}</p>}
                {(d.workMode || d.lookingFor?.length > 0) && (
                  <span>
                    <Target />
                    {[d.workMode, ...(d.lookingFor || [])].filter(Boolean).join(' · ')}
                  </span>
                )}
                {investor && (d.investorType || d.ticketMin || d.ticketMax) && (
                  <span>
                    <Building2 />
                    <span>
                      {d.investorType}
                      {d.investorType && (d.ticketMin || d.ticketMax) ? ' · ' : ''}
                      {!!(d.ticketMin || d.ticketMax) && <InvestmentRange d={d} />}
                    </span>
                  </span>
                )}
                {!investor && !!(p.hours || d.sessionMode || d.duration) && (
                  <span>
                    <Clock3 />
                    {[d.sessionMode, d.duration, p.hours ? p.hours + ' h/week' : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
                {!!d.stages?.length && (
                  <span>
                    <Rocket />
                    {d.stages.join(' · ')}
                  </span>
                )}
                {!!p.interests.length && (
                  <div className="pf-interests">
                    <b>{p.role === 'general' ? 'Interests' : 'Industries'}</b>
                    <span>{p.interests.join(' · ')}</span>
                  </div>
                )}
                {own && !visibleWork && (
                  <button
                    className="pf-hint"
                    onClick={() => edit({ kind: 'profile', start: info.tab })}
                  >
                    {mentor ? 'Add mentoring details' : 'Add ' + info.title.toLowerCase()}
                  </button>
                )}
              </div>
            )}
          </div>
          {(p.skills.length > 0 || own) && (
            <div className="pf-skills">
              <Manage {...shared} title="Skills" start="Skills & interests" />
              <div className="pf-tags">
                {p.skills.map((k) => (
                  <span key={k}>{k}</span>
                ))}
                {own && (
                  <button onClick={() => edit({ kind: 'profile', start: 'Skills & interests' })}>
                    <Plus />
                    {p.skills.length ? 'Add skill' : 'Add your skills'}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}
      {(own || p.achievements.length > 0 || p.certificates.length > 0) && (
        <div className="pf-credentials">
          {['achievements', 'certificates'].map((kind) => (
            <Highlights key={kind} {...{ p, kind, own, edit }} />
          ))}
        </div>
      )}
      {mentor && !!p.reviews?.length && (
        <section className="card pad stack" id="mentor-reviews">
          <div className="row between">
            <h2>Mentor reviews</h2>
            <b className="pf-rating">
              <Star /> {p.rating} / 5 · {p.review_count}{' '}
              {p.review_count === 1 ? 'review' : 'reviews'}
            </b>
          </div>
          {p.reviews.map((review, i) => (
            <article className="pf-review" key={i}>
              <Link to={'/people/' + review.id}>
                <b>{review.name}</b>
              </Link>
              <small>{review.mentored ? 'Completed mentorship' : 'Community rating'}</small>
              <strong>
                <Star /> {review.stars}/5
              </strong>
              <p>{review.note}</p>
            </article>
          ))}
          {p.review_count > p.reviews.length && <small>Showing the 20 most recent reviews.</small>}
        </section>
      )}
      {!own &&
        !visibleWork &&
        !visibleAbout &&
        !p.skills.length &&
        !p.achievements.length &&
        !p.certificates.length &&
        !p.reviews?.length && (
          <div className="empty">This member hasn’t shared a professional background yet.</div>
        )}
    </>
  )
}
function PickStartup({ close, items }) {
  const [query, search] = useState(''),
    [term, set] = useState(''),
    [offset, page] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => {
      set(query.trim())
      page(0)
    }, 250)
    return () => clearTimeout(t)
  }, [query])
  const rows = useData('/startups?pickable=yes&offset=' + offset + '&q=' + encodeURIComponent(term))
  return (
    <Modal title="Feature a startup" close={close}>
      <p>
        Choose a public listing you want to highlight. Members can see it only if they already have
        access.
      </p>
      <label>
        Search public startups
        <input type="search" value={query} onChange={(e) => search(e.target.value)} />
      </label>
      <Result state={rows} empty="No eligible public startups found.">
        {(entries) =>
          entries.map((s) => {
            const added = items.some((x) => x.id === s.id)
            return (
              <Action
                className="pf-choice"
                key={s.id}
                to="/me/featured"
                body={{ startup: s.id, on: true }}
                disabled={added}
                message="Startup featured"
                after={close}
              >
                <span>
                  {s.name}
                  <small>
                    {s.category} · {s.city}
                  </small>
                </span>
                {added ? <Check /> : <Plus />}
              </Action>
            )
          })
        }
      </Result>
      <Pager offset={offset} size={rows.data?.length} change={page} />
    </Modal>
  )
}
function Startups({ p, own }) {
  const member = p.role === 'general'
  const [open, set] = useState(false),
    [offset, page] = useState(0)
  const rows = useData(
    '/startups?' + (member ? 'owner=' : 'featuredBy=') + p.id + '&offset=' + offset
  )
  const items = rows.data || []
  return (
    <div className="stack">
      <header className="row between pf-section-header">
        <h2>{member ? 'Startups' : 'Featured startups'}</h2>
        {own &&
          (member ? (
            <Link className="btn" to="/mine">
              Manage startups <ChevronRight />
            </Link>
          ) : (
            <button
              className="primary"
              disabled={!rows.data || items.length >= 3}
              onClick={() => set(true)}
            >
              <Plus />
              Feature a startup
            </button>
          ))}
      </header>
      {!member && (
        <p>
          {own
            ? 'Select up to three public listings. Your private deals and mentoring requests stay private.'
            : 'These are personal selections. They do not establish a mentoring or investment relationship.'}
        </p>
      )}
      <Result
        state={rows}
        empty={
          member
            ? own
              ? 'Your own startups will appear here.'
              : 'No startups are visible to you.'
            : 'No featured startups to show.'
        }
      >
        {(list) => (
          <div className="grid2">
            {list.map((s) => (
              <div className="pf-project" key={s.id}>
                <StartupTile s={s} />
                {own && member && !s.archived && (
                  <Link className="btn" to={'/edit/' + s.id}>
                    <Pencil /> Edit startup
                  </Link>
                )}
                {own && !member && (
                  <Action
                    to="/me/featured"
                    body={{ startup: s.id, on: false }}
                    confirm="Remove this listing from your profile?"
                    message="Removed from profile"
                  >
                    <X /> Remove from profile
                  </Action>
                )}
              </div>
            ))}
          </div>
        )}
      </Result>
      <Pager offset={offset} size={items.length} change={page} />
      {open && <PickStartup close={() => set(false)} items={items} />}
    </div>
  )
}
function Activity({ p, tab, own, go }) {
  const [offset, page] = useState(0),
    [compose, set] = useState(false)
  const rows = useData('/posts?author=' + p.id + '&section=' + tab + '&offset=' + offset)
  const photos = tab === 'photos',
    ideas = tab === 'ideas'
  const label = photos ? 'Share a photo' : ideas ? 'Share an idea' : 'Create post'
  return (
    <div className="stack">
      <header className="row between pf-section-header">
        <h2>{sections[tab][0]}</h2>
        {own && (
          <button className="primary" onClick={() => set(true)}>
            <Plus />
            {label}
          </button>
        )}
      </header>
      <Result
        state={rows}
        empty={
          <div className="pf-empty">
            {photos ? <ImageIcon /> : ideas ? <Lightbulb /> : <MessageSquareText />}
            <p>{own ? 'You haven’t shared any ' + tab + ' yet.' : 'No ' + tab + ' to show.'}</p>
          </div>
        }
      >
        {(list) =>
          photos ? (
            <div className="pf-gallery">
              {list.map((post) => (
                <Link
                  key={post.id}
                  to={'/post/' + post.id}
                  aria-label={'Open photo post · ' + post.body.slice(0, 70)}
                >
                  <SecureImage src={'/posts/' + post.id + '/image'} alt={'Shared by ' + p.name} />
                </Link>
              ))}
            </div>
          ) : (
            list.map((post) => <Post key={post.id} post={post} />)
          )
        }
      </Result>
      <Pager offset={offset} size={rows.data?.length} change={page} />
      {compose && (
        <Composer
          close={() => set(false)}
          kind={ideas ? 'Idea' : 'Update'}
          requireImage={photos}
          onPublish={(kind) => {
            page(0)
            if (ideas && kind !== 'Idea') go('posts')
          }}
        />
      )}
    </div>
  )
}
function NetworkList({ kind, p, close }) {
  const [offset, set] = useState(0)
  const { me } = useApp()
  const rows = useData('/people/' + p.id + '/network?list=' + kind + '&offset=' + offset)
  return (
    <Modal title={kind === 'followers' ? 'Followers' : 'Following'} close={close}>
      <small>
        {p.name} · {kind === 'followers' ? p.followers : p.following_count}
      </small>
      <Result
        state={rows}
        empty={kind === 'followers' ? 'No followers yet.' : 'No profiles followed yet.'}
      >
        {(list) =>
          list.map((item) => (
            <Link
              className="networkPerson"
              key={item.id}
              to={item.id === me.id ? '/profile' : '/people/' + item.id}
              onClick={close}
            >
              <Avatar p={item} />
              <span>
                <b>{item.name}</b>
                <small>
                  {roles[item.role]}
                  {item.heading ? ' · ' + item.heading : ''}
                </small>
              </span>
              <ChevronRight />
            </Link>
          ))
        }
      </Result>
      <Pager offset={offset} size={rows.data?.length} change={set} />
    </Modal>
  )
}
function RateMentor({ p, close }) {
  const { run } = useApp()
  const [stars, set] = useState(p.my_rating?.stars || 0)
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="Rate mentor" close={close}>
      <div className="row">
        <Avatar p={p} />
        <strong>{p.name}</strong>
      </div>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          const note = new FormData(e.currentTarget).get('note')
          await run('/people/' + p.id + '/rating', 'put', { stars, note }, 'Rating saved', close)
          setBusy(false)
        }}
      >
        <div role="group" aria-label="Rating" className="mentorStars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={n + ' stars'}
              aria-pressed={stars === n}
              onClick={() => set(n)}
            >
              <Star fill={n <= stars ? 'currentColor' : 'none'} />
            </button>
          ))}
          <b>{stars ? stars + ' / 5' : 'Choose a rating'}</b>
        </div>
        <label>
          What was helpful? (optional)
          <textarea name="note" maxLength={800} defaultValue={p.my_rating?.note || ''} />
        </label>
        <small>
          Your name, rating and feedback will be visible to members. You can update your rating
          later.
        </small>
        <button disabled={!stars || busy} className="primary">
          {p.my_rating ? 'Update rating' : 'Submit rating'}
        </button>
      </form>
    </Modal>
  )
}

export function Profile() {
  const { id } = useParams(),
    { me, ready } = useApp(),
    [params, setParams] = useSearchParams()
  const own = !id || Number(id) === me.id,
    pid = own ? me.id : Number(id)
  const state = useData(ready ? '/people/' + pid : null)
  const p = own ? { ...state.data, ...me } : state.data
  const [modal, edit] = useState(null),
    close = () => edit(null)
  const location = useLocation()
  useEffect(() => edit(null), [pid])
  const requested = params.get('tab')
  const tab = ready && Object.hasOwn(sections, requested) ? requested : 'overview'
  useEffect(() => {
    if (!own && ready) call('/visits', 'post', { kind: 'profile', target: pid }).catch(() => {})
  }, [pid, own, ready])
  useEffect(() => {
    if (tab === 'overview' && location.hash === '#mentor-reviews' && p?.reviews?.length)
      document.getElementById('mentor-reviews')?.scrollIntoView({ block: 'start' })
  }, [tab, location.key, location.hash, p?.reviews?.length])
  if (!p) return <p>{state.error || 'Loading profile…'}</p>
  return (
    <div className="pf-page">
      <MemberHeader {...{ p, own, edit, tab, ready }} />
      {!ready && own && (
        <section className="card pf-verification">
          <ShieldCheck />
          <div>
            <b>
              {p.status === 'pending'
                ? 'Review in progress'
                : 'Complete your ' + roles[p.role].toLowerCase() + ' profile'}
            </b>
            <p>
              {p.status === 'pending'
                ? 'You can keep editing while an administrator reviews your request.'
                : 'You can edit your profile and photo now. Community activity opens after approval.'}
            </p>
          </div>
          <button onClick={() => edit({ kind: 'verification' })}>
            {p.status === 'pending' ? 'Review status' : 'Request review'}
          </button>
        </section>
      )}
      {tab === 'overview' ? (
        <Overview {...{ p, own, edit }} />
      ) : tab === 'startups' ? (
        <Startups {...{ p, own }} />
      ) : (
        <Activity key={tab} {...{ p, tab, own }} go={(tab) => setParams({ tab })} />
      )}
      {['followers', 'following'].includes(modal?.kind) && (
        <NetworkList p={p} kind={modal.kind} close={close} />
      )}
      {modal?.kind === 'rating' && !own && p.role === 'mentor' && (
        <RateMentor p={p} close={close} />
      )}
      {own && modal?.kind === 'profile' && <EditProfile start={modal.start} close={close} />}
      {own && modal?.kind === 'photo' && <PhotoEditor close={close} />}
      {own && modal?.kind === 'verification' && <ReviewPanel close={close} />}
      {own && ['achievements', 'certificates'].includes(modal?.kind) && (
        <CredentialEditor {...modal} close={close} />
      )}
      {modal?.kind === 'viewPhoto' && (
        <Modal title={p.name} close={close}>
          <SecureImage src={'/people/' + pid + '/photo'} alt={p.name} />
        </Modal>
      )}
    </div>
  )
}
