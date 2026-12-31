import { Emblem } from './parts'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Mail,
  Smartphone,
  Compass,
  ArrowRight,
  Users,
  GraduationCap,
  TrendingUp,
} from 'lucide-react'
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
    'Build a team around your idea',
    'Choose Create startup to recruit teammates, decide who can see your solution and track your work together.',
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
                    <div className="row">
                      {s.logo_version && <Emblem s={s} source="showcase" size={41} />}
                      <h3>{s.name}</h3>
                    </div>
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
            'Can an established company hire here?',
            'Yes. Use a general account and select Create → Add company. Introduce your business, then post a paid job. You can skip the startup pitch.',
          ],
          [
            'What can others see?',
            'Public startups show their solution to your chosen audiences. A private listing shares its summary until you grant access. Invite-only startups stay out of discovery.',
          ],
          [
            'Does NexusGhar charge for access?',
            'Access is free. The startup or company sets the compensation for each role. NexusGhar does not process payments.',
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
const pinField = [
  'code',
  'Six-digit code',
  'text',
  false,
  { pattern: '[0-9]{6}', inputMode: 'numeric', maxLength: 6, autoComplete: 'one-time-code' },
]
const newPassword = [
  'password',
  'Password · 12 or more characters',
  'password',
  false,
  { minLength: 12, maxLength: 72, autoComplete: 'new-password' },
]
function LocalCode() {
  return (
    <small className="outbox">
      Local delivery is on. Open the latest <code>*-code.txt</code> for this contact in{' '}
      <code>.local/mail</code> on the server.
    </small>
  )
}
export function RecoverRole({ items, close }) {
  const { reload, say } = useApp()
  const [step, set] = useState()
  if (!items?.length) return null
  return (
    <details className="oldRoles">
      <summary>Recover previous profiles ({items.length})</summary>
      <div className="stack">
        <p>
          Each role now has a separate login. Keep your work by verifying an unused email or phone
          number for each previous profile.
        </p>
        {step ? (
          <>
            <p>{step.message}</p>
            {step.delivery === 'local' && <LocalCode />}
            <Form
              key="confirm"
              fields={[pinField, newPassword]}
              submit="Activate separate account"
              save={async (v) => {
                await call('/me/recover-profile', 'post', { ...step.request, ...v })
                await reload()
                close()
                say('Profile recovered. Sign out to use its new login.')
              }}
            />
            <button onClick={() => set(null)}>Use another contact</button>
          </>
        ) : (
          <Form
            key="choose"
            fields={[
              [
                'profile',
                'Previous profile',
                items.map((i) => [i.id, roles[i.role] + ' · ' + i.name]),
              ],
              ['contact', 'New email or phone number'],
            ]}
            submit="Send confirmation code"
            save={async (v) => {
              const value = v.contact.trim(),
                request = { profile: +v.profile, [value.includes('@') ? 'email' : 'phone']: value }
              set({ ...(await call('/me/recover-profile', 'post', request)), request })
            }}
          />
        )}
      </div>
    </details>
  )
}
export function Entry({ mode }) {
  const { role: pick = 'general' } = useParams()
  const role =
    Object.hasOwn(roles, pick) && !(pick === 'admin' && mode === 'register') ? pick : 'general'
  const admin = role === 'admin',
    register = mode === 'register',
    signin = mode === 'login',
    contactOnly = mode === 'forgot' || mode === 'resend'
  const { login } = useApp()
  const [method, select] = useState(
    !admin && new URLSearchParams(window.location.search).get('via') === 'phone' ? 'phone' : 'email'
  )
  const [sent, set] = useState(null),
    [token] = useState(() => window.location.hash.slice(1))
  const mobile = method === 'phone',
    via = mobile ? '?via=phone' : ''
  const reset = mode === 'forgot',
    purpose = reset ? 'reset' : 'verify'
  const title = {
    login: admin ? 'Admin login' : 'Welcome back',
    register: 'Create your account',
    forgot: 'Reset your password',
    resend: 'Resend verification',
    verify: 'Verify email',
    reset: 'Set a new password',
  }[mode]
  const fields = [
    ...(register
      ? [['name', 'Full name', 'text', false, { autoComplete: 'name', maxLength: 90 }]]
      : []),
    ...(register || signin || contactOnly
      ? [
          mobile
            ? [
                'phone',
                'Phone number',
                'tel',
                false,
                { autoComplete: 'tel', placeholder: '98XXXXXXXX or +977…', maxLength: 32 },
              ]
            : [
                'email',
                'Email',
                'email',
                false,
                { autoComplete: 'email', placeholder: 'you@example.com' },
              ],
        ]
      : []),
    ...(signin
      ? [
          [
            'password',
            'Password',
            'password',
            false,
            { autoComplete: 'current-password', maxLength: 72 },
          ],
        ]
      : register || mode === 'reset'
        ? [newPassword]
        : []),
  ]
  const success = () => set({ done: true, message: 'All set. You can now sign in.' })
  async function submit(v) {
    if (signin)
      return login(await call('/auth/login', 'post', { ...v, ...(admin ? { role: 'admin' } : {}) }))
    const result = await call('/auth/' + (contactOnly ? 'send-' + purpose : mode), 'post', {
      ...v,
      ...(register ? { role } : contactOnly ? {} : { token }),
    })
    if (!register && !contactOnly) success()
    else set({ ...result, phone: v.phone })
  }
  return (
    <main className="entry gate">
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
          <Link className="accent" to="/">
            ← Homepage
          </Link>
          {!sent && !admin && (signin || register) && (
            <nav aria-label="Account access" className="accessTabs">
              <Link to={'/login' + via} aria-current={signin ? 'page' : undefined}>
                Sign in
              </Link>
              <Link to={'/register/' + role + via} aria-current={register ? 'page' : undefined}>
                Sign up
              </Link>
            </nav>
          )}
          <h1>
            {sent?.done
              ? mode === 'reset' || reset
                ? 'Password updated'
                : mobile
                  ? 'Phone verified'
                  : 'Email verified'
              : sent
                ? mobile
                  ? 'Enter your code'
                  : reset
                    ? 'Reset your password'
                    : 'Verify your email'
                : title}
          </h1>
          {sent ? (
            <>
              <p className="notice" role="status">
                {sent.message}
              </p>
              {!sent.done && (
                <>
                  {mobile ? (
                    <>
                      {sent.delivery === 'local' && <LocalCode />}
                      <Form
                        key="code"
                        fields={[pinField, ...(reset ? [newPassword] : [])]}
                        submit={reset ? 'Set password' : 'Verify phone'}
                        save={async (v) => {
                          await call('/auth/phone-' + purpose, 'post', { ...v, phone: sent.phone })
                          success()
                        }}
                      />
                      <small>
                        Codes expire in 10 minutes. Wait one minute before requesting a new code.
                      </small>
                    </>
                  ) : (
                    <>
                      {sent.delivery === 'local' && (
                        <section className="outbox stack">
                          <strong>Local setup in VS Code</strong>
                          <p>
                            Open <code>.local/mail</code> and find the latest{' '}
                            <code>{reset ? '*-reset.txt' : '*-verify.txt'}</code> file for your
                            address. Open the full link in your browser.
                          </p>
                        </section>
                      )}
                      <small>Use the newest link within 30 minutes. Keep it private.</small>
                    </>
                  )}
                  <Link
                    className="accent"
                    to={(reset ? '/forgot/' : '/resend/') + role + via}
                    onClick={() => set(null)}
                  >
                    {mobile
                      ? 'Request a new code'
                      : reset
                        ? 'Request another reset link'
                        : 'Resend verification'}
                  </Link>
                </>
              )}
              <Link className="primary" to={'/login/' + role + via}>
                Sign in
              </Link>
            </>
          ) : (
            <>
              {register && (
                <>
                  <div className="choice">
                    {Object.entries(roles)
                      .slice(0, 3)
                      .map(([k, v], i) => {
                        const Icon = [Users, GraduationCap, TrendingUp][i]
                        return (
                          <Link
                            key={k}
                            className={role === k ? 'selected' : ''}
                            aria-current={role === k ? 'page' : undefined}
                            to={'/register/' + k + via}
                          >
                            <Icon />
                            {v}
                          </Link>
                        )
                      })}
                  </div>
                  <small>
                    {role === 'general'
                      ? 'Start a venture, join a team or hire for a company.'
                      : 'Approval is required before you can connect.'}{' '}
                    Each email or phone number can have one role.
                  </small>
                </>
              )}
              {mode === 'verify' && <p>Confirm your email to finish setting up your account.</p>}
              {!admin && (register || signin || contactOnly) && (
                <div role="group" aria-label="Contact method" className="methodTabs">
                  <button aria-pressed={!mobile} onClick={() => select('email')}>
                    <Mail /> Email
                  </button>
                  <button aria-pressed={mobile} onClick={() => select('phone')}>
                    <Smartphone /> Phone
                  </button>
                </div>
              )}
              <Form
                key={method}
                fields={fields}
                save={submit}
                submit={
                  signin
                    ? 'Sign in'
                    : register
                      ? 'Create account'
                      : contactOnly
                        ? mobile
                          ? 'Send code'
                          : 'Send email'
                        : title
                }
              />
              {mode === 'verify' && (
                <Link to={'/resend/' + role}>Request a new verification link</Link>
              )}
              {signin && (
                <div className="row between">
                  <Link to={'/forgot/' + role + via}>Forgot password?</Link>
                  {!admin && <Link to={'/resend/' + role + via}>Resend verification</Link>}
                </div>
              )}
              {signin ? (
                <Link className="staffLink" to={admin ? '/login' : '/login/admin'}>
                  {admin ? 'Member login' : 'Admin login'}
                </Link>
              ) : (
                !register && <Link to={'/login/' + role + via}>Back to sign in</Link>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  )
}
