import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Compass, ArrowRight, Users, GraduationCap, TrendingUp } from 'lucide-react'
import { useApp, roles, call, useData, Form, Result, Tabs } from './ui'
export function Logo() {
  return (
    <Link to="/" className="logo">
      <img src="/img/nexusghar.png" alt="" />
      <b>
        Nexus<span>Ghar</span>
      </b>
    </Link>
  )
}
const guide = {
  'Build a startup': [
    'general',
    'Share an idea or an established business',
    'Create a startup, control who sees your solution, recruit teammates and track work together.',
  ],
  'Join a team': [
    'general',
    'Find a role that fits your skills',
    'List your interests and compare paid and equity roles. You can join a team and start your own venture with the same general account.',
  ],
  Mentor: [
    'mentor',
    'Help founders tackle real problems',
    'List your expertise, request approval and respond to startup requests. Propose a milestone or arrange a session.',
  ],
  Invest: [
    'investor',
    'Meet founders raising capital',
    'Apply for review, find ventures, express interest and follow up in a private conversation once the founder accepts.',
  ],
}
export function Home() {
  const { me } = useApp(),
    state = useData('/showcase'),
    [tab, set] = useState('Build a startup')
  const [role, title, desc] = guide[tab]
  return (
    <div className="landing">
      <header className="top">
        <div className="bound row between">
          <Logo />
          <nav className="row">
            <a href="#explore">Explore startups</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQs</a>
          </nav>
          <div className="row">
            {me ? (
              <Link className="primary" to="/">
                {me.role === 'admin' ? 'Admin' : 'Community'}
              </Link>
            ) : (
              <>
                <Link to="/login">Log in</Link>
                <Link className="primary" to="/register">
                  Join free
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <div className="hero">
        <div className="bound">
          <div className="eyebrow">Nepal’s startup community</div>
          <h1>
            Find your people.
            <br />
            <span>Build together.</span>
          </h1>
          <p>
            Start a venture, join a team or meet the mentors and investors who can help your idea
            grow.
          </p>
          <div className="row">
            <Link className="primary" to={me ? '/' : '/register'}>
              {me ? 'Open NexusGhar' : 'Get started free'}
            </Link>
            <a className="btn" href="#explore">
              <Compass />
              Explore startups
            </a>
          </div>
        </div>
      </div>
      <section className="bound section" id="explore">
        <h2>Explore startups</h2>
        <p>Meet teams who chose to share their ventures publicly.</p>
        <Result
          state={state}
          empty={
            <div className="stack">
              <h3>No public startups yet</h3>
              <p>Publish a summary when you’re ready. You decide who can see your solution.</p>
              <div>
                {!me ? (
                  <Link className="primary" to="/register/general">
                    Join as a general user
                  </Link>
                ) : me.role === 'general' ? (
                  <Link className="primary" to="/create">
                    Create startup
                  </Link>
                ) : (
                  <Link to="/">Return to your account</Link>
                )}
              </div>
            </div>
          }
        >
          {(rows) => (
            <div className="trio">
              {rows.map((s) => (
                <article className="card" key={s.id}>
                  <div
                    className="art"
                    style={{
                      backgroundImage:
                        'url(/img/' +
                        (s.category === 'Agriculture' ? 'krishi' : 'nepal') +
                        '.webp)',
                    }}
                  />
                  <div className="pad stack">
                    <small>
                      {s.category} · {s.city}
                    </small>
                    <h3>{s.name}</h3>
                    <p>{s.summary}</p>
                    <Link className="accent" to={me ? '/startup/' + s.id : '/login'}>
                      {me ? 'View startup' : 'Log in to explore'} <ArrowRight />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </Result>
      </section>
      <section className="tint" id="how">
        <div className="bound section stack">
          <h2>How it works</h2>
          <Tabs values={Object.keys(guide)} value={tab} onChange={set} />
          <h3>{title}</h3>
          <p>{desc}</p>
          <div>
            <Link className="primary" to={me ? '/' : '/register/' + role}>
              {me ? 'Go to community' : 'Join as ' + roles[role]}
            </Link>
          </div>
        </div>
      </section>
      <section id="faq" className="bound section">
        <h2>Frequently asked questions</h2>
        {[
          [
            'Can I join a team and start my own?',
            'Yes. Both options are included in a general account.',
          ],
          [
            'What can others see?',
            'Public startups show their solution to your chosen audiences. A private listing shares its summary until you grant access. Invite-only startups stay out of discovery.',
          ],
          [
            'Does NexusGhar charge for access?',
            'Access is free. A role’s compensation terms come from the startup. NexusGhar does not process payments.',
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <footer className="bound row between">
        <Logo />
        <Link to="/login/admin">Admin login</Link>
      </footer>
    </div>
  )
}
export function Entry({ mode }) {
  const { role: pick = 'general' } = useParams(),
    role =
      Object.hasOwn(roles, pick) && !(pick === 'admin' && mode === 'register') ? pick : 'general'
  const { login } = useApp(),
    [sent, set] = useState(null)
  const reg = mode === 'register',
    admin = role === 'admin',
    signin = mode === 'login',
    byEmail = ['forgot', 'resend'].includes(mode)
  const [code] = useState(() => window.location.hash.slice(1))
  const waitingForLink = sent && (reg || byEmail)
  const resetLink = mode === 'forgot'
  const localDelivery = sent?.delivery === 'local'
  const title = {
    register: 'Create your account',
    login: admin ? 'Admin login' : 'Welcome back',
    forgot: 'Reset your password',
    resend: 'Resend verification email',
    verify: 'Verify email',
    reset: 'Set a new password',
  }[mode]
  const fields = [
    ...(reg ? [['name', 'Full name']] : []),
    ...(byEmail || reg || signin ? [['email', 'Email', 'email']] : []),
    ...(!byEmail && mode !== 'verify'
      ? [
          [
            'password',
            signin ? 'Password' : 'Password · 12 or more characters',
            'password',
            false,
            {
              minLength: signin ? 1 : 12,
              maxLength: 72,
              autoComplete: signin ? 'current-password' : 'new-password',
            },
          ],
        ]
      : []),
  ]
  async function submit(v) {
    if (signin) return login(await call('/auth/login', 'post', { ...v, role }))
    const u = { forgot: 'send-reset', resend: 'send-verify' }[mode] || mode
    const data = await call('/auth/' + u, 'post', {
      ...v,
      ...(reg ? { role } : !byEmail ? { token: code } : {}),
    })
    set({ ...data, message: data.message || 'All set. You can now sign in.' })
  }
  return (
    <main className="entry">
      <aside>
        <Logo />
        <h1>
          Build together
          <br />
          in Nepal.
        </h1>
      </aside>
      <div>
        <section className="stack">
          <Link to="/" className="accent">
            ← Homepage
          </Link>
          <h1>
            {waitingForLink
              ? resetLink
                ? 'Reset your password'
                : 'Verify your email'
              : sent
                ? mode === 'verify'
                  ? 'Email verified'
                  : 'Password updated'
                : title}
          </h1>
          {sent ? (
            <>
              <p className="notice" role="status">
                {sent.message}
              </p>
              {waitingForLink && (
                <>
                  {localDelivery && (
                    <section className="outbox stack">
                      <strong>Local setup in VS Code</strong>
                      <ol>
                        <li>
                          Open the project folder <code>.local/mail</code>.
                        </li>
                        <li>
                          Find the newest <code>{resetLink ? '*-reset.txt' : '*-verify.txt'}</code>{' '}
                          for your email address.
                        </li>
                        <li>
                          Open the full link in your browser and{' '}
                          {resetLink ? 'choose your new password.' : 'select Verify email.'}
                        </li>
                      </ol>
                      <small>
                        Only the operator of this computer can open those files. Email delivery is
                        off.
                      </small>
                    </section>
                  )}
                  <small>
                    Links expire after 30 minutes. Use the newest link and keep it private.
                  </small>
                  <Link
                    className="accent"
                    to={(resetLink ? '/forgot/' : '/resend/') + role}
                    onClick={() => set(null)}
                  >
                    {resetLink ? 'Request another reset link' : 'Resend verification'}
                  </Link>
                </>
              )}
              <Link className="primary" to={'/login/' + role}>
                Log in
              </Link>
            </>
          ) : (
            <>
              {mode === 'verify' && (
                <p>
                  Confirm your address to finish setting up your {roles[role].toLowerCase()}{' '}
                  account.
                </p>
              )}
              {!admin && (reg || signin) && (
                <>
                  <div className="choice">
                    {Object.entries(roles)
                      .slice(0, 3)
                      .map(([k, v], i) => {
                        const Icon = [Users, GraduationCap, TrendingUp][i]
                        return (
                          <Link
                            key={k}
                            className={k === role ? 'selected' : ''}
                            to={'/' + mode + '/' + k}
                          >
                            <Icon />
                            {v}
                          </Link>
                        )
                      })}
                  </div>
                  <p>
                    {role === 'general'
                      ? 'Create a startup, join a team or explore with one account.'
                      : 'Mentor and investor profiles require approval before connecting.'}
                  </p>
                </>
              )}
              <Form
                fields={fields}
                save={submit}
                submit={
                  signin
                    ? 'Log in as ' + roles[role].toLowerCase()
                    : reg
                      ? 'Create account'
                      : byEmail
                        ? 'Send email'
                        : title
                }
              />
              {mode === 'verify' && (
                <Link className="accent" to={'/resend/' + role}>
                  Request a new verification link
                </Link>
              )}
              {signin && (
                <div className="row between">
                  <Link to={'/forgot/' + role}>Forgot password?</Link>
                  <Link to={'/resend/' + role}>Resend verification</Link>
                </div>
              )}
              {!admin && (
                <Link className="accent" to={(signin ? '/register/' : '/login/') + role}>
                  {signin ? 'Create a new account' : 'Already registered? Log in'}
                </Link>
              )}
              {signin && (
                <Link to={admin ? '/login' : '/login/admin'}>
                  {admin ? 'Member login' : 'Admin login'}
                </Link>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  )
}
