import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  Navigate,
  useNavigate,
  useLocation,
  useMatch,
} from 'react-router-dom'
import { MotionConfig, motion } from 'framer-motion'
import {
  Menu,
  ChevronDown,
  ChevronRight,
  LogOut,
  Globe,
  History,
  Flag,
  FileText,
  MessageCircle,
  Plus,
  House,
  LayoutDashboard,
  Eye,
  CalendarDays,
  Bookmark,
  Users,
  Rocket,
  BriefcaseBusiness,
  Building2,
  GraduationCap,
  TrendingUp,
  PanelsTopLeft,
  Settings,
  Inbox,
  ShieldCheck,
} from 'lucide-react'
import {
  Context,
  useApp,
  refresh,
  session,
  call,
  Avatar,
  roles,
  Modal,
  trusted,
  Action,
  useData,
} from './ui'
import { Logo, Home, Entry, RecoverRole } from './entry'
import { Feed, SinglePost } from './social'
import { People, Projects, Project, Openings, Editor, Workspace, WorkspaceList } from './startups'
import { useDisclosure } from './useDisclosure'
import { Companies, CompanyPage, CompanyEditor } from './companies'
import { Requests, Messages, Schedule } from './connect'
import { Admin, Saved } from './management'
import { NotificationBell, Notifications, useNotifications } from './notifications'
import { Dashboard, Views } from './dashboards'
import { Emblem } from './parts'
import './NexusGhar-Colors.css'
import './style.css'
import { Profile } from './profile'
import './design.css'
import './members.css'
import './refinements.css'
import './NexusGhar-Profile-Colors.css'
import './notifications.css'
import './community.css'
import './companies.css'
function Account({ close }) {
  const { me, recoverable, logout } = useApp()
  return (
    <Modal title="My account" close={close}>
      <p>
        {me.email || me.phone} · {roles[me.role]}
      </p>
      {me.role !== 'admin' && (
        <>
          <Link className="btn" to="/profile" onClick={close}>
            My profile
          </Link>
          <RecoverRole items={recoverable} close={close} />
        </>
      )}
      <Link to="/about" onClick={close}>
        NexusGhar homepage
      </Link>
      <button onClick={() => logout(false)}>Sign out</button>
      <button onClick={() => logout(true)}>Sign out on all devices</button>
    </Modal>
  )
}
function CreateMenu() {
  const { container, trigger, open, setOpen, close } = useDisclosure()
  return (
    <div className="createAnchor" ref={container}>
      <button
        className="primary createTrigger"
        type="button"
        aria-label="Create"
        aria-expanded={open}
        aria-controls={open ? 'creation-options' : undefined}
        ref={trigger}
        onClick={() => setOpen(!open)}
      >
        <Plus aria-hidden="true" />
        <span>Create</span>
        <ChevronDown className="createArrow" aria-hidden="true" />
      </button>
      {open && (
        <section className="createMenu" id="creation-options" aria-label="Create options">
          <Link to="/create" onClick={close} aria-label="Create startup">
            <span className="createGlyph">
              <Rocket />
            </span>
            <span>
              <strong>Create startup</strong>
              <small>Build a team, find mentors or raise funds.</small>
            </span>
            <ChevronRight />
          </Link>
          <Link to="/companies/new" onClick={close} aria-label="Add company">
            <span className="createGlyph">
              <Building2 />
            </span>
            <span>
              <strong>Add company</strong>
              <small>Introduce your business and post paid jobs.</small>
            </span>
            <ChevronRight />
          </Link>
        </section>
      )}
    </div>
  )
}
function Layout() {
  const { me, ready, requestCount, unread, work, logout, adminState } = useApp(),
    admin = me.role === 'admin',
    general = me.role === 'general'
  const [modal, set] = useState(''),
    close = () => set('')
  const location = useLocation()
  // Share the detail request so a candidate sees Opportunities highlighted
  // while the employer stays in My companies.
  const companyId = useMatch('/companies/:id')?.params.id
  const company = useData(
    ready && companyId && companyId !== 'new' ? '/companies/' + companyId : null
  )
  useEffect(() => {
    close()
    window.scrollTo(0, 0)
  }, [location.pathname])
  const navitem = ([url, title, Icon, n]) => (
    <NavLink
      end={url === '/' || url === '/companies'}
      key={url}
      to={url}
      onClick={close}
      className={({ isActive }) => {
        const parent =
          (url === '/mine' && /^\/(create|edit)(\/|$)/.test(location.pathname)) ||
          (url === '/companies' &&
            (company.data?.owner || /^\/companies\/(new|\d+\/edit)$/.test(location.pathname)))
        const discovery =
          (url === '/startups' && location.pathname.startsWith('/startup/')) ||
          (url === '/opportunities' && company.data && !company.data.owner)
        return isActive || parent || discovery ? 'active' : undefined
      }}
    >
      <Icon />
      {title}
      {n > 0 ? <em>{n}</em> : null}
    </NavLink>
  )
  const explore = [
    ['/', 'Community', House],
    ['/startups', 'Startups', Rocket],
    ['/opportunities', 'Opportunities', BriefcaseBusiness],
    ['/mentors', 'Mentors', GraduationCap],
    ['/investors', 'Investors', TrendingUp],
  ]
  const personal = [
    ['/messages', 'Messages', MessageCircle, unread],
    [
      '/requests',
      general ? 'Requests' : me.role === 'mentor' ? 'Mentoring requests' : 'Deal pipeline',
      Inbox,
      requestCount,
    ],
    ['/schedule', 'My schedule', CalendarDays],
    ['/saved', 'Saved items', Bookmark],
  ]
  const overview = [
    ['/dashboard', 'Dashboard', LayoutDashboard],
    ['/views', 'Views', Eye],
  ]
  const tools = [
    [
      '/workspace',
      'Workspace',
      PanelsTopLeft,
      work.data?.tasks.filter((t) => t.state !== 'done').length,
    ],
    ['/mine', 'My startups', Rocket],
    ['/companies', 'My companies', Building2],
    ['/members', 'Find members', Users],
  ]
  const accounts = adminState.data?.counts
  const adminPlatform = [
    ['/', 'Overview', LayoutDashboard],
    ['/admin/accounts', 'Accounts', Users],
    ['/admin/startups', 'Business listings', Building2],
  ]
  const adminSafety = [
    ['/admin/reviews', 'Verification queue', ShieldCheck, accounts?.pending],
    ['/admin/reports', 'Reports', Flag, accounts?.reports],
    ['/admin/deals', 'Funding reports', TrendingUp],
    ['/admin/log', 'Activity log', History],
  ]
  const current =
    [...adminPlatform, ...adminSafety].find(([url]) => url === location.pathname)?.[1] ||
    'Notifications'
  const signOut = (
    <button title="Log out" aria-label="Log out" onClick={() => logout(false)}>
      <LogOut />
      {admin && 'Log out'}
    </button>
  )
  const accountTools = (
    <button onClick={() => set('account')}>
      <Settings />
      Account settings
    </button>
  )
  const identity = (
    <Link to={admin ? '/' : '/profile'} className="identity" onClick={close}>
      <Avatar p={me} />
      <span>
        <b>{me.name}</b>
        <small>
          {admin
            ? 'Administrator'
            : general
              ? me.heading || roles.general
              : ready
                ? 'Verified ' + roles[me.role].toLowerCase()
                : roles[me.role] + ' · ' + me.status}
        </small>
      </span>
      {!admin && <ChevronRight className="chevy" />}
    </Link>
  )
  const sidebar = admin ? (
    <div className="rail consoleRail" data-role="admin">
      <div className="adminBrand">
        <Logo />
        <small>Admin console</small>
      </div>
      <nav aria-label="Platform">
        <small>Platform</small>
        {adminPlatform.map(navitem)}
      </nav>
      <nav aria-label="Trust and safety">
        <small>Trust &amp; safety</small>
        {adminSafety.map(navitem)}
      </nav>
      <div className="bottomTools">
        {accountTools}
        {signOut}
      </div>
      {identity}
    </div>
  ) : (
    <>
      <div className="rail card" data-role={me.role}>
        {identity}
        {ready ? (
          <>
            <nav aria-label="Overview">{overview.map(navitem)}</nav>
            <nav aria-label="Personal">
              <small>Personal</small>
              {personal.map(navitem)}
            </nav>
            {general && (
              <nav aria-label="Work and hiring">
                <small>Work &amp; hiring</small>
                {tools.map(navitem)}
              </nav>
            )}
            {general && !!work.data?.teams.length && (
              <div className="teamLinks">
                <small>My teams</small>
                {work.data.teams.map((t) => (
                  <NavLink key={t.id} to={'/workspace/' + t.id} onClick={close}>
                    <Emblem s={t} size={33} />
                    <span>
                      <b>{t.name}</b>
                      <small>{t.position}</small>
                    </span>
                  </NavLink>
                ))}
              </div>
            )}
            {modal === 'menu' && (
              <nav aria-label="Explore">
                <small>Explore</small>
                {explore.map(navitem)}
              </nav>
            )}
          </>
        ) : (
          <nav aria-label="Account review">
            {navitem(['/profile', 'Review status', ShieldCheck])}
            <p className="reviewHint">
              After approval you can browse startups, opportunities, mentors and investors here.
            </p>
          </nav>
        )}
        <div className="bottomTools">
          {accountTools}
          {signOut}
        </div>
      </div>
      <Link to="/about" className="backHome">
        <Globe /> NexusGhar homepage
      </Link>
    </>
  )
  return (
    <div className={admin ? 'consoleView appView' : 'appView'}>
      <header className="top signedTop">
        <div className="row shell-width">
          <div className="row brandRow">
            <button
              className="icon mobile-only"
              aria-label="Open sidebar"
              onClick={() => set('menu')}
            >
              <Menu />
            </button>
            {admin ? (
              <div className="crumb">
                <span>Admin console</span>
                <ChevronRight />
                <strong>{current}</strong>
              </div>
            ) : (
              <Logo />
            )}
          </div>
          {ready && (
            <nav aria-label="Explore" className="mainTabs">
              {explore.map(navitem)}
            </nav>
          )}
          <div className="row accountRow">
            {general &&
              (location.pathname === '/create' ? (
                <button
                  type="button"
                  className="draftBtn"
                  aria-label="Save draft"
                  onClick={() => document.getElementById('saveDraft')?.click()}
                >
                  <FileText />
                  <span>Save draft</span>
                </button>
              ) : (
                <CreateMenu />
              ))}
            <NotificationBell />
            <button className="plain" aria-label="My account" onClick={() => set('account')}>
              <Avatar p={me} />
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <div className="shell-width shell">
        <aside aria-label="Main navigation">{sidebar}</aside>
        <motion.main
          key={location.pathname}
          initial={{ opacity: 0.65 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
        >
          <Routes>
            <Route path="/notifications" element={<Notifications key={location.key} />} />
            {admin ? (
              <Route path="*" element={<Admin />} />
            ) : (
              <>
                <Route path="/profile" element={<Profile />} />
                {ready ? (
                  <>
                    <Route path="/" element={<Feed />} />
                    <Route path="/post/:id" element={<SinglePost />} />
                    <Route path="/people/:id" element={<Profile />} />
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/views" element={<Views />} />
                    <Route path="/startups" element={<Projects />} />
                    <Route path="/startup/:id" element={<Project />} />
                    <Route
                      path="/companies/new"
                      element={general ? <CompanyEditor /> : <Navigate to="/" replace />}
                    />
                    <Route path="/companies/:id" element={<CompanyPage state={company} />} />
                    <Route path="/opportunities" element={<Openings />} />
                    <Route path="/mentors" element={<People type="mentor" />} />
                    <Route path="/investors" element={<People type="investor" />} />
                    <Route path="/requests" element={<Requests />} />
                    <Route path="/messages/:id?" element={<Messages />} />
                    <Route path="/schedule" element={<Schedule />} />
                    <Route path="/saved" element={<Saved />} />
                    {general && (
                      <>
                        <Route path="/mine" element={<Projects mine />} />
                        <Route path="/companies" element={<Companies />} />
                        <Route path="/companies/:id/edit" element={<CompanyEditor />} />
                        <Route path="/create" element={<Editor />} />
                        <Route path="/edit/:id" element={<Editor />} />

                        <Route path="/workspace" element={<WorkspaceList />} />
                        <Route path="/workspace/:id" element={<Workspace />} />
                        <Route path="/members" element={<People type="member" />} />
                      </>
                    )}
                  </>
                ) : null}
                <Route path="*" element={<Navigate to={ready ? '/' : '/profile'} replace />} />
              </>
            )}
          </Routes>
        </motion.main>
      </div>
      {modal === 'menu' && (
        <Modal title="Navigation" close={close}>
          {sidebar}
        </Modal>
      )}
      {modal === 'account' && <Account close={close} />}
    </div>
  )
}
function App() {
  const [auth, setAuth] = useState(),
    [revision, rev] = useState(0),
    [toast, setToast] = useState(''),
    timer = useRef(),
    nav = useNavigate(),
    loc = useLocation()
  const me = auth?.profile,
    ready = !!me && (me.role === 'general' || trusted(me)) && me.role !== 'admin'
  function say(text) {
    setToast(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 4000)
  }
  async function reload() {
    setAuth(await call('/me'))
    rev((x) => x + 1)
  }
  useEffect(() => {
    refresh()
      .then(reload)
      .catch(() => setAuth(null))
  }, [])
  useEffect(() => {
    if (!me) return
    const focus = () => {
      if (!document.hidden) reload().catch(() => {})
    }
    window.addEventListener('focus', focus)
    return () => window.removeEventListener('focus', focus)
  }, [me?.id])
  async function login(data) {
    session(data)
    await reload()
    nav(loc.state?.from || '/', { replace: true })
  }
  async function logout(all) {
    try {
      await call(all ? '/auth/logout-all' : '/auth/logout', 'post')
      session(null)
      setAuth(null)
      nav('/')
    } catch (e) {
      say(e.message)
    }
  }
  async function run(to, method, body, message = 'Saved', after) {
    try {
      const data = await call(to, method, body)
      if (after) await after(data)
      if (['/me', '/me/photo', '/me/verification'].includes(to)) await reload()
      else rev((x) => x + 1)
      if (message) say(message)
      return data
    } catch (e) {
      say(e.message)
      return null
    }
  }
  return (
    <Context.Provider
      value={{
        me,
        ready,
        revision,
        toast,
        reload,
        login,
        logout,
        run,
        say,
        recoverable: auth?.recoverable,
        categories: auth?.categories,
      }}
    >
      {auth === undefined ? (
        <div className="bound section">Opening NexusGhar…</div>
      ) : (
        <DataRoot key={me?.id || 0} />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Context.Provider>
  )
}
function DataRoot() {
  const context = useApp(),
    { me, ready } = context,
    loc = useLocation()
  const unread = useData(ready ? '/inbox/unread' : null, 20000)
  const c = useData(ready ? '/connections?limit=100' : null, 30000),
    notifications = useNotifications(),
    s = useData(ready ? '/saved' : null),
    work = useData(me?.role === 'general' ? '/my-work' : null),
    adminState = useData(
      me?.role === 'admin' ? '/admin' + (loc.pathname === '/admin/reviews' ? loc.search : '') : null
    )
  return (
    <Context.Provider
      value={{
        ...context,
        connections: c.data || [],
        unread: unread.data?.total || 0,
        requestCount: unread.data?.requests || 0,
        notifications,
        saved: s.data || [],
        connectionState: c,
        work,
        adminState,
      }}
    >
      <Routes>
        <Route path="/about" element={<Home />} />
        {['login', 'register', 'verify', 'reset', 'resend', 'forgot'].map((mode) => (
          <Route
            key={mode}
            path={'/' + mode + '/:role?'}
            element={
              me && ['login', 'register'].includes(mode) ? (
                <Navigate to="/" />
              ) : (
                <Entry key={loc.pathname} mode={mode} />
              )
            }
          />
        ))}
        {!me && <Route path="/" element={<Home />} />}
        <Route
          path="*"
          element={
            me ? (
              <Layout />
            ) : (
              <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />
            )
          }
        />
      </Routes>
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </BrowserRouter>
)
