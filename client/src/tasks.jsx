import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  PanelsTopLeft,
  Plus,
  Circle,
  CircleDashed,
  CircleCheck,
  LockKeyhole,
  Archive,
  ChevronRight,
  Settings2,
} from 'lucide-react'
import { useApp, useData, Result, Modal, Form, day, Heading } from './ui'
import { Emblem, plural, Tick, prettyDate } from './parts'
const states = [
  ['open', 'To do'],
  ['in_progress', 'In progress'],
  ['done', 'Done'],
]
export function SpaceLinks({ id }) {
  const { work } = useApp(),
    teams = work.data?.teams || [],
    nav = useNavigate()
  return (
    <>
      <nav className="spaceLinks" aria-label="Workspaces">
        <Link to="/workspace" aria-current={!id ? 'page' : undefined}>
          <PanelsTopLeft />
          <span>
            My tasks<small>{plural(teams.length, 'startup')}</small>
          </span>
        </Link>
        {teams.map((t) => (
          <Link
            key={t.id}
            to={'/workspace/' + t.id}
            aria-current={t.id === +id ? 'page' : undefined}
          >
            <Emblem s={t} size={37} />
            <span>
              {t.name}
              <small>{t.position}</small>
            </span>
          </Link>
        ))}
      </nav>
      <label className="spacePicker">
        Workspace
        <select
          aria-label="Workspace"
          value={id || ''}
          onChange={(e) => nav('/workspace' + (e.target.value ? '/' + e.target.value : ''))}
        >
          <option value="">My tasks · All startups</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} · {t.position}
            </option>
          ))}
        </select>
      </label>
    </>
  )
}
export function WorkspaceHeader({ s, team, tab, set, more, add }) {
  const { me } = useApp(),
    own = s?.owner_id === me.id
  const primary = ['Tasks', 'Milestones', 'Resources', 'Team', 'Updates']
  return (
    <>
      <Heading
        title="Workspace"
        sub={s ? 'Private to your team · ' + s.name : 'Your assigned tasks across all teams.'}
      >
        <button className="primary" onClick={add}>
          <Plus />
          Add task
        </button>
      </Heading>
      <SpaceLinks id={s?.id} />
      {s && (
        <section className="card teamTitle">
          <div className="panelLine">
            <Emblem s={s} size={54} />
            <div className="lineInfo">
              <h2>{s.name}</h2>
              <small>
                {team.find((p) => p.id === me.id)?.title} · {plural(team.length, 'member')}
              </small>
            </div>
            <Link to={'/startup/' + s.id} className="btn">
              <Settings2 />
              {own ? 'Manage startup' : 'Startup page'}
            </Link>
          </div>
          <div className="workTabs">
            {primary.map((k) => (
              <button key={k} aria-pressed={tab === k} onClick={() => set(k)}>
                {k}
              </button>
            ))}
            <select
              aria-label="More workspace tools"
              value={more.includes(tab) ? tab : ''}
              onChange={(e) => set(e.target.value)}
            >
              <option disabled value="">
                More
              </option>
              {more.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
        </section>
      )}
    </>
  )
}
function Details({ job, team, close }) {
  const { me, run, work } = useApp()
  const [sid, select] = useState(job.startup_id || work.data?.teams?.[0]?.id)
  const query = useData(!team && sid ? '/startups/' + sid + '/workspace' : null)
  const users = team || query.data?.team,
    own = work.data?.teams?.find((t) => t.id === +sid)?.owner_id === me.id
  const statusOnly = job.id && !own,
    canEdit = own || job.assignee === me.id
  return (
    <Modal title={job.id ? (statusOnly ? 'Task details' : 'Edit task') : 'Add task'} close={close}>
      {!team && !job.id && (
        <label>
          Startup
          <select value={sid} onChange={(e) => select(+e.target.value)}>
            {work.data.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {statusOnly && (
        <>
          <h3>{job.title}</h3>
          <p className="body">{job.body}</p>
          <p>
            {job.person} · {prettyDate(job.due)}
          </p>
        </>
      )}
      {query.error ? (
        <p role="alert">{query.error}</p>
      ) : !users ? (
        <p>Opening team…</p>
      ) : statusOnly && !canEdit ? (
        <p>Only the founder and assignee can change this task.</p>
      ) : (
        <Form
          key={sid}
          submit={job.id ? 'Save changes' : 'Create task'}
          initial={{
            ...(statusOnly
              ? {}
              : {
                  title: job.title || '',
                  body: job.body || '',
                  assignee: job.id ? job.assignee || '' : me.id,
                  due: job.due || '',
                }),
            state: job.state || 'open',
          }}
          fields={[
            ...(statusOnly
              ? []
              : [
                  ['title', 'Task name', 'text', false, { maxLength: 160 }],
                  ['body', 'Details', 'area', true, { maxLength: 2000 }],
                  [
                    'assignee',
                    'Assigned to',
                    users.map((p) => [p.id, p.name + (p.id === me.id ? ' (you)' : '')]),
                    true,
                  ],
                  ['due', 'Due date', 'date', true],
                ]),
            ...(job.id || own ? [['state', 'Status', states]] : []),
          ]}
          save={(v) =>
            run(
              job.id ? '/work/' + job.id : '/startups/' + sid + '/work',
              job.id ? 'patch' : 'post',
              statusOnly
                ? { state: v.state }
                : {
                    ...v,
                    assignee: +v.assignee || null,
                    due: v.due || null,
                    ...(job.id ? {} : { kind: 'task' }),
                  },
              'Task saved',
              close
            )
          }
        />
      )}
    </Modal>
  )
}
export function TaskBoard({ tasks, s, team, job, show }) {
  const { me, run } = useApp(),
    done = tasks.filter((t) => t.state === 'done').length
  return (
    <>
      <section className="card taskBoard">
        <div className="row between">
          <h2>{s ? 'Team tasks' : 'My tasks'}</h2>
          <small>
            {done} of {tasks.length} complete
          </small>
        </div>
        <progress aria-label="Tasks completed" value={done} max={tasks.length || 1} />
        {states.map(([state, title], index) => {
          const Icon = [Circle, CircleDashed, CircleCheck][index],
            rows = tasks
              .filter((t) => t.state === state)
              .sort((a, b) => (a.due || 'z').localeCompare(b.due || 'z') || b.id - a.id)
          return (
            <div key={state}>
              <h3>
                <Icon />
                {title} <span>{rows.length}</span>
              </h3>
              {rows.map((t) => {
                const owner = (s || t).owner_id === me.id,
                  canEdit = owner || t.assignee === me.id
                const person =
                  t.assignee === me.id
                    ? 'You'
                    : !t.assignee
                      ? 'Unassigned'
                      : team?.find((p) => p.id === t.assignee)?.name || 'Former teammate'
                return (
                  <div key={t.id} className={'taskLine ' + state}>
                    {canEdit ? <Tick item={t} /> : <LockKeyhole className="muted" />}
                    <button className="taskName" onClick={() => show({ ...t, person })}>
                      <strong>{t.title}</strong>
                      <small>
                        {(s || t).name} · {person} ·{' '}
                        <span
                          className={state !== 'done' && t.due && t.due <= day() ? 'urgent' : ''}
                        >
                          {prettyDate(t.due)}
                        </span>
                      </small>
                    </button>
                    <span className={'chip ' + state}>{title}</span>
                    {owner ? (
                      <button
                        className="icon archive"
                        title="Archive task"
                        aria-label={'Archive ' + t.title}
                        onClick={() => {
                          if (confirm('Archive this task?'))
                            run('/work/' + t.id, 'patch', { state: 'archived' }, 'Task archived')
                        }}
                      >
                        <Archive />
                      </button>
                    ) : (
                      <ChevronRight className="chevy" />
                    )}
                  </div>
                )
              })}
              {!rows.length && state === 'open' && !tasks.length && (
                <div className="quiet">
                  {s
                    ? 'No tasks yet. Add a task for yourself or a teammate.'
                    : 'You have no assigned tasks. Choose a team or add a task.'}
                </div>
              )}
            </div>
          )
        })}
      </section>
      {job && <Details job={job} team={team} close={() => show(null)} />}
    </>
  )
}
export function WorkspaceList() {
  const { work } = useApp(),
    [job, show] = useState(null)
  return (
    <Result state={work}>
      {({ teams, tasks }) => (
        <div className="stack workspace">
          {teams.length ? (
            <>
              <WorkspaceHeader add={() => show({})} />
              <TaskBoard tasks={tasks} job={job} show={show} />
            </>
          ) : (
            <>
              <Heading title="Workspace" sub="Your personal tasks and private team spaces." />
              <section className="card pad stack noTeams">
                <PanelsTopLeft />
                <h2>No team workspaces yet</h2>
                <p>
                  A private workspace opens when you create a startup or accept a team invitation.
                </p>
                <div className="row">
                  <Link to="/create" className="primary">
                    <Plus />
                    Create startup
                  </Link>
                  <Link to="/opportunities" className="btn">
                    Find a team
                  </Link>
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </Result>
  )
}
