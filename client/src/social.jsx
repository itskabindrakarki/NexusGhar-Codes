import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Rocket,
  Lightbulb,
  CircleHelp,
  Image as ImageIcon,
  ListChecks,
  UsersRound,
  UserRoundPlus,
} from 'lucide-react'
import { Tick, prettyDate, plural } from './parts'
import { Heart, MessageCircle, Share2, Flag, Pencil, Trash2 } from 'lucide-react'
import {
  useApp,
  useData,
  Result,
  Modal,
  Form,
  Action,
  Save,
  Avatar,
  Name,
  SecureImage,
  Pager,
  fmt,
} from './ui'
export function Composer({ close, kind = 'Update', onPublish, requireImage = false, venture }) {
  const { run, work, me } = useApp()
  const startups =
    work.data?.teams.filter((s) => s.owner_id === me.id && s.visibility === 'public') || []
  const [startup, select] = useState(venture ? String(venture.id) : '')
  return (
    <Modal title="Share with the community" close={close}>
      <Form
        fields={[
          ['kind', 'Post type', ['Update', 'Idea', 'Question', 'Milestone', 'Story']],
          ['body', 'Your post', 'area', false, { maxLength: 3000 }],
          [
            'photo',
            requireImage ? 'Choose an image' : 'Image (optional)',
            'file',
            !requireImage,
            { accept: 'image/jpeg,image/png,image/webp' },
          ],
        ]}
        initial={{ kind }}
        submit="Publish"
        save={async (v) => {
          const fd = new FormData()
          fd.append('kind', v.kind)
          if (startup) fd.append('startup_id', startup)
          fd.append('body', v.body)
          if (v.photo?.length) fd.append('file', v.photo[0])
          await run('/posts', 'post', fd, 'Published', () => {
            close()
            onPublish?.(v.kind)
          })
        }}
      >
        {venture ? (
          <p className="notice">
            Posting about <b>{venture.name}</b>
          </p>
        ) : (
          me.role === 'general' && (
            <label>
              Post about
              <select value={startup} onChange={(e) => select(e.target.value)}>
                <option value="">Personal post</option>
                {startups.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )
        )}
        <small>
          {startup
            ? 'Only members in the startup’s selected audience can see this post.'
            : me.role === 'general' && !startups.length
              ? 'Only public startups you own can be tagged. Private startup updates belong in Workspace.'
              : 'Visible to signed-in members. Leave confidential details out.'}
        </small>
      </Form>
    </Modal>
  )
}
function Comments({ path }) {
  const { me, run } = useApp(),
    rows = useData(path + '/comments'),
    [body, set] = useState('')
  return (
    <section className="stack">
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault()
          if (await run(path + '/comments', 'post', { body }, 'Comment posted')) set('')
        }}
      >
        <input
          aria-label="Comment"
          value={body}
          maxLength={1000}
          required
          onChange={(e) => set(e.target.value)}
          placeholder="Add a comment…"
        />
        <button className="primary">Send</button>
      </form>
      <Result state={rows} empty="Start the conversation.">
        {(cs) =>
          cs.map((c) => (
            <div key={c.id}>
              <Link className="accent" to={'/people/' + c.author_id}>
                {c.name}
              </Link>
              <p>{c.body}</p>
              {c.author_id === me.id && (
                <Action to={'/comments/' + c.id} method="delete" confirm="Delete comment?">
                  Delete
                </Action>
              )}
            </div>
          ))
        }
      </Result>
    </section>
  )
}
export function Post({ post: p, inStartup = false }) {
  const { me, say, run } = useApp(),
    path = '/posts/' + p.id
  const [open, set] = useState(false)
  return (
    <article className="card pad stack storyCard">
      <div className="row between">
        <Name
          p={{
            ...p,
            id: p.author_id,
            heading: (
              <>
                {p.heading && <span className="postOccupation">{p.heading}</span>}
                <time dateTime={p.created_at} title={fmt(p.created_at)}>
                  {fmt(p.created_at)}
                </time>
              </>
            ),
          }}
        />
        <div className="row">
          <span className="tag" data-kind={p.kind}>
            {p.kind}
          </span>
          <Save kind="post" id={p.id} />
        </div>
      </div>

      {!inStartup && p.startup_id && (
        <Link to={'/startup/' + p.startup_id} className="startupByline">
          <Rocket /> {p.startup_name} <span>View startup →</span>
        </Link>
      )}
      <p className="body">{p.body}</p>
      {p.photo && <SecureImage src={path + '/image'} alt={'Image shared by ' + p.name} />}
      <div className="row postActions">
        <Action
          className={p.liked ? 'active' : ''}
          to={path + '/like'}
          body={{ on: !p.liked }}
          message=""
        >
          <Heart fill={p.liked ? 'currentColor' : 'none'} />
          {p.likes}
        </Action>
        <button aria-label="Comments" onClick={() => set(!open)}>
          <MessageCircle />
          {plural(p.comments, 'comment')}
        </button>
        <button
          onClick={async () => {
            const url = location.origin + '/post/' + p.id
            try {
              await navigator.clipboard.writeText(url)
              say('Link copied')
            } catch {
              window.prompt('Copy this post link', url)
            }
          }}
        >
          <Share2 />
          Share
        </button>
        {me.id === p.author_id ? (
          <Action
            aria-label="Delete post"
            to={path}
            method="delete"
            confirm="Remove this post and its comments?"
            message="Post deleted"
          >
            <Trash2 />
          </Action>
        ) : (
          <button
            aria-label="Report post"
            onClick={() => {
              const reason = prompt('Why should this post be reviewed?')
              if (reason) run(path + '/report', 'post', { reason }, 'Sent to moderators')
            }}
          >
            <Flag />
          </button>
        )}
      </div>
      {open && <Comments path={path} />}
    </article>
  )
}
export function SinglePost() {
  const { id } = useParams(),
    row = useData('/posts?post=' + id)
  return (
    <Result state={row} empty="This post is unavailable.">
      {(posts) => <Post post={posts[0]} />}
    </Result>
  )
}
export function Feed() {
  const { me, work } = useApp(),
    [composer, compose] = useState(null),
    [mode, modeSet] = useState('Latest'),
    [offset, page] = useState(0)
  const posts = useData(
    '/posts?offset=' + offset + '&following=' + (mode === 'Following' ? 'yes' : 'no')
  )
  const people = useData('/people?limit=4&role=' + (me.role === 'general' ? 'mentor' : 'general')),
    todos = useData('/todos')
  const general = me.role === 'general',
    tasks = general
      ? (work.data?.tasks || []).filter((t) => t.state !== 'done')
      : (todos.data || []).filter((t) => !t.done)
  const investors = useData(general ? '/people?limit=2&role=investor' : null)
  const suggestions = general
    ? [
        people.data?.[0],
        investors.data?.[0],
        people.data?.[1],
        investors.data?.[1],
        people.data?.[2],
      ]
        .filter(Boolean)
        .slice(0, 3)
    : people.data?.slice(0, 3)
  const shortcuts = [
    [ImageIcon, 'Photo', { requireImage: true }],
    [Lightbulb, 'Idea', { kind: 'Idea' }],
    [CircleHelp, 'Question', { kind: 'Question' }],
  ]
  return (
    <div className="feed">
      <div className="stack">
        <section className="card feedComposer" aria-label="Create a post">
          <button className="prompt" onClick={() => compose({})}>
            <Avatar p={me} />
            <span>Share an update or ask a question…</span>
          </button>
          <div className="composerChoices">
            {shortcuts.map(([Icon, title, options]) => (
              <button key={title} onClick={() => compose(options)}>
                <Icon aria-hidden="true" />
                {title}
              </button>
            ))}
            <button className="primary" onClick={() => compose({})}>
              <Pencil aria-hidden="true" />
              Post
            </button>
          </div>
        </section>
        <div className="feedLabel">
          <h1>Community feed</h1>
          <div className="feedModes" role="group" aria-label="Feed">
            {['Latest', 'Following'].map((label) => (
              <button
                key={label}
                aria-pressed={mode === label}
                onClick={() => {
                  modeSet(label)
                  page(0)
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <Result
          state={posts}
          empty={
            mode === 'Latest'
              ? 'Share the first update with your community.'
              : 'Follow someone to see their posts here.'
          }
        >
          {(list) => list.map((p) => <Post key={p.id} post={p} />)}
        </Result>
        <Pager offset={offset} size={posts.data?.length} change={page} />
      </div>
      <aside className="stack feedAside">
        <div className="card pad">
          <div className="row between">
            <h2>
              <ListChecks />
              My tasks
            </h2>
            <Link className="smallLink" to={general ? '/workspace' : '/schedule'}>
              View all
            </Link>
          </div>
          {tasks.slice(0, 3).map((t) => (
            <div className="miniTask" key={t.id}>
              <Tick item={t} personal={!general} />
              <Link to={general ? '/workspace/' + t.startup_id : '/schedule?day=' + t.due}>
                <b>{t.title}</b>
                <small>
                  {t.name && t.name + ' · '}
                  {prettyDate(t.due)}
                </small>
              </Link>
            </div>
          ))}
          {!tasks.length && (
            <p className="feedQuiet">
              {general
                ? 'Tasks assigned to you in Workspace will appear here.'
                : 'Add a reminder in My schedule.'}
            </p>
          )}
        </div>
        <div className="card pad">
          <h2>
            <UsersRound />
            People to meet
          </h2>
          {suggestions?.map((p) => (
            <div className="miniPerson" key={p.id}>
              <Name p={{ ...p, heading: p.role === 'general' ? p.heading : '', city: '' }} />
              <Link aria-label={'View ' + p.name + ' profile'} to={'/people/' + p.id}>
                <UserRoundPlus />
              </Link>
            </div>
          ))}
          {!suggestions?.length && (
            <p className="feedQuiet">Suggestions will appear as members join.</p>
          )}
          {general && (
            <div className="row between morePeople">
              <Link to="/mentors" className="smallLink">
                All mentors
              </Link>
              <Link to="/investors" className="smallLink">
                All investors
              </Link>
            </div>
          )}
        </div>
      </aside>
      {composer && (
        <Composer
          {...composer}
          close={() => compose(null)}
          onPublish={() => {
            page(0)
            modeSet('Latest')
          }}
        />
      )}
    </div>
  )
}
