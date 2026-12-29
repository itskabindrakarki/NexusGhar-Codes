import { WorkspaceHeader, TaskBoard } from './tasks'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Plus, File } from 'lucide-react'
import { useApp, useData, Result, Modal, Form, Action, SecureImage, fmt, day, stages } from './ui'
export function Workspace() {
  const { id } = useParams()
  return <TeamSpace key={id} id={id} />
}
function TeamSpace({ id }) {
  const [jobEdit, edit] = useState(null)
  const base = '/startups/' + id,
    state = useData(base + '/workspace'),
    { me, connections, run } = useApp()
  const [tab, set] = useState('Tasks'),
    [modal, show] = useState(null),
    close = () => show(null)
  return (
    <Result state={state}>
      {({ s, items, progress, team, history, documents, grants }) => {
        const own = me.id === s.owner_id,
          people = team.map((p) => [p.id, p.name])
        const more = [
          'Overview',
          'Validation',
          'Progress Passport',
          ...(own ? ['Mentorship', 'Files'] : []),
        ]
        const kind = {
          Resources: 'resource',
          Validation: 'validation',
          Milestones: 'milestone',
          Updates: 'update',
        }[tab]
        const list =
          tab === 'Mentorship'
            ? items.filter(
                (i) => (i.kind === 'feedback' || i.state === 'proposed') && i.state !== 'archived'
              )
            : items.filter((i) => i.kind === kind && !['archived', 'proposed'].includes(i.state))
        const row = (w) => (
          <article className="card pad stack" key={w.id}>
            <div className="row between">
              <b>{w.title}</b>
              <span className="tag">
                {w.kind} · {w.state}
              </span>
            </div>
            {w.body && (
              <p className="body">
                {w.kind === 'resource' && /^https?:\/\/\S+$/i.test(w.body) ? (
                  <a href={w.body} rel="noreferrer" target="_blank" className="accent">
                    {w.body}
                  </a>
                ) : (
                  w.body
                )}
              </p>
            )}
            <small>
              By {w.creator_name}{' '}
              {w.assignee && ' · Assigned to ' + team.find((p) => p.id === w.assignee)?.name}{' '}
              {w.due && ' · ' + w.due}
              {w.state === 'open' && w.kind === 'task' && w.due && w.due < day()
                ? ' · Overdue'
                : ''}
            </small>
            <div className="row">
              {w.state === 'proposed' ? (
                <button className="primary" onClick={() => show({ work: w })}>
                  Accept and assign
                </button>
              ) : (
                <>
                  {['task', 'milestone'].includes(w.kind) &&
                    (own || (w.assignee === me.id && w.state === 'open')) && (
                      <Action
                        to={'/work/' + w.id}
                        method="patch"
                        body={{ state: w.state === 'done' ? 'open' : 'done' }}
                      >
                        {w.state === 'done' ? 'Reopen' : 'Complete'}
                      </Action>
                    )}
                  {own && w.kind !== 'feedback' && (
                    <button onClick={() => show({ work: w })}>Edit</button>
                  )}
                </>
              )}
              {own && (
                <Action
                  to={'/work/' + w.id}
                  method="patch"
                  body={{ state: 'archived' }}
                  confirm="Archive this item?"
                >
                  {w.state === 'proposed' ? 'Decline' : 'Archive'}
                </Action>
              )}
            </div>
          </article>
        )
        const progressPanel = (
          <section className="card pad stack">
            <div className="row between">
              <h2>
                {progress.percent == null
                  ? 'Set your first milestone'
                  : progress.percent + '% complete'}
              </h2>
              <b>
                {progress.done} / {progress.total} milestones
              </b>
            </div>
            <progress value={progress.percent || 0} max="100" />
            <div className="journey">
              {stages.map((st, i) => (
                <span key={st} className={s.stage === st ? 'tag' : ''}>
                  {i + 1}. {st}
                </span>
              ))}
            </div>
          </section>
        )
        const job = modal?.work,
          investors = connections.filter(
            (c) => c.kind === 'investment' && c.startup_id === s.id && c.status === 'accepted'
          )
        return (
          <div className="stack workspace">
            <WorkspaceHeader
              s={s}
              team={team}
              tab={tab}
              set={set}
              more={more}
              add={() => {
                set('Tasks')
                edit({ startup_id: s.id })
              }}
            />
            {tab === 'Tasks' && (
              <TaskBoard
                tasks={items.filter(
                  (t) => t.kind === 'task' && ['open', 'in_progress', 'done'].includes(t.state)
                )}
                s={s}
                team={team}
                job={jobEdit}
                show={edit}
              />
            )}
            {tab === 'Milestones' && progressPanel}
            {tab === 'Overview' && (
              <>
                {progressPanel}
                <div className="row">
                  {own && (
                    <>
                      <Link className="btn" to={'/edit/' + id}>
                        Update stage
                      </Link>
                      <Link className="btn" to="/mentors">
                        Find mentors
                      </Link>
                      <Link className="btn" to="/investors">
                        Find investors
                      </Link>
                    </>
                  )}
                </div>
                <h2>Open tasks</h2>
                {items
                  .filter((i) => i.kind === 'task' && ['open', 'in_progress'].includes(i.state))
                  .map(row)}
                <button onClick={() => set('Tasks')}>Manage tasks</button>
              </>
            )}
            {tab === 'Progress Passport' && (
              <>
                {progressPanel}
                <p>Visible to your team. Private notes and files stay out of this summary.</p>
                <button onClick={() => window.print()}>Print or save PDF</button>
                <section className="card pad stack">
                  <h2>Journey</h2>
                  {history.map((h) => (
                    <p key={h.id}>
                      {fmt(h.changed_at)} · {h.stage} · {h.reason}
                    </p>
                  ))}
                </section>
                {items
                  .filter(
                    (i) =>
                      ['validation', 'milestone', 'update'].includes(i.kind) &&
                      ['open', 'done'].includes(i.state)
                  )
                  .map((i) => (
                    <article className="card pad" key={i.id}>
                      <small>
                        {i.kind} · {i.due || fmt(i.created_at)} · {i.state}
                      </small>
                      <h3>{i.title}</h3>
                      <p>{i.body}</p>
                    </article>
                  ))}
              </>
            )}
            {(kind || tab === 'Mentorship') && (
              <>
                <div className="row between">
                  <h2>{tab}</h2>
                  {kind && (own || kind !== 'milestone') && (
                    <button className="primary" onClick={() => show({ work: { kind } })}>
                      <Plus />
                      Add {kind}
                    </button>
                  )}
                </div>
                {list.length ? (
                  list.map(row)
                ) : (
                  <div className="empty">
                    {tab === 'Mentorship'
                      ? 'Mentor feedback and proposed work will appear here.'
                      : 'No entries yet.'}
                  </div>
                )}
              </>
            )}
            {tab === 'Team' && (
              <>
                {team.map((p) => (
                  <div className="card pad row between" key={p.id}>
                    <Link to={'/people/' + p.id}>
                      {p.name} · {p.title}
                    </Link>
                    {own && p.id !== me.id && (
                      <Action
                        method="delete"
                        to={base + '/team/' + p.id}
                        confirm="End this member’s workspace access?"
                      >
                        Remove
                      </Action>
                    )}
                  </div>
                ))}
                {own && (
                  <Link to="/members" className="primary">
                    Find members
                  </Link>
                )}
              </>
            )}
            {tab === 'Files' && (
              <>
                <section className="card pad stack">
                  <h2>Private image files</h2>
                  <p>
                    Approved founders can share a pitch slide with one accepted investor at a time.
                    A downloaded copy can’t be recalled.
                  </p>
                  <Form
                    fields={[
                      ['name', 'File title'],
                      [
                        'file',
                        'JPG, PNG or WebP · up to 5 MB',
                        'file',
                        false,
                        { accept: 'image/png,image/jpeg,image/webp' },
                      ],
                    ]}
                    submit="Upload privately"
                    save={(v) => {
                      const fd = new FormData()
                      fd.append('name', v.name)
                      fd.append('file', v.file[0])
                      return run(base + '/files', 'post', fd)
                    }}
                  />
                </section>
                {documents.map((d) => (
                  <div className="card pad row between" key={d.id}>
                    <button onClick={() => show({ preview: d })}>
                      <File />
                      {d.name}
                    </button>
                    <button onClick={() => show({ share: d })}>Share with investor</button>
                  </div>
                ))}
                {grants.map((g) => (
                  <div key={g.id} className="card pad row between">
                    <span>
                      {g.name} · {g.recipient}
                      <small>{g.revoked_at ? 'Revoked' : 'Expires ' + fmt(g.expires_at)}</small>
                    </span>
                    {!g.revoked_at && (
                      <Action
                        to={'/grants/' + g.id}
                        method="delete"
                        confirm="Revoke this viewer’s access?"
                      >
                        Revoke
                      </Action>
                    )}
                  </div>
                ))}
              </>
            )}
            {job && (
              <Modal
                title={
                  (job.state === 'proposed' ? 'Accept ' : job.id ? 'Edit ' : 'Add ') + job.kind
                }
                close={close}
              >
                <Form
                  initial={{
                    title: job.title || '',
                    body: job.body || '',
                    assignee: job.assignee || '',
                    due: job.due || '',
                  }}
                  fields={[
                    ['title', job.kind === 'validation' ? 'Question or hypothesis' : 'Title'],
                    [
                      'body',
                      job.kind === 'validation'
                        ? 'Method, sample size and findings'
                        : job.kind === 'resource'
                          ? 'Link or notes'
                          : 'Details',
                      'area',
                      job.kind !== 'validation',
                    ],
                    ...(job.kind === 'resource'
                      ? []
                      : [
                          [
                            'due',
                            job.kind === 'validation' ? 'Research date' : 'Date',
                            'date',
                            job.kind !== 'validation',
                          ],
                          ['assignee', 'Assigned to', people, true],
                        ]),
                  ]}
                  save={(v) =>
                    run(
                      job.id ? '/work/' + job.id : base + '/work',
                      job.id ? 'patch' : 'post',
                      {
                        ...v,
                        assignee: +v.assignee || null,
                        due: v.due || null,
                        ...(!job.id
                          ? { kind: job.kind }
                          : job.state === 'proposed'
                            ? { state: 'open' }
                            : {}),
                      },
                      'Workspace updated',
                      close
                    )
                  }
                />
              </Modal>
            )}
            {modal?.preview && (
              <Modal title={modal.preview.name} close={close}>
                <SecureImage src={'/files/' + modal.preview.id} alt={modal.preview.name} />
              </Modal>
            )}
            {modal?.share && (
              <Modal title="Share privately" close={close}>
                {investors.length ? (
                  <Form
                    fields={[
                      ['connection', 'Investor', investors.map((c) => [c.id, c.other_name])],
                      ['purpose', 'Purpose'],
                      ['days', 'Days of access', 'number', false, { min: 1, max: 90 }],
                    ]}
                    save={(v) =>
                      run(
                        '/files/' + modal.share.id + '/grants',
                        'post',
                        { ...v, connection: +v.connection, days: +v.days },
                        'Access granted',
                        close
                      )
                    }
                  />
                ) : (
                  <p>Accept an investor introduction first.</p>
                )}
              </Modal>
            )}
          </div>
        )
      }}
    </Result>
  )
}
