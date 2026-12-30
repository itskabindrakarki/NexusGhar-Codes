import { useEffect, useReducer, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  BellRing,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Inbox,
  MessageCircle,
  MessagesSquare,
  PanelsTopLeft,
  Rocket,
  ShieldCheck,
  X,
} from 'lucide-react'
import { call, day, fmt, useApp, useData } from './ui'
import { dateInNepal } from './parts'

const feed = '/notifications/feed'
const categories = {
  messages: ['Messages', MessageCircle, 'blue'],
  requests: ['Requests', Inbox, 'violet'],
  schedule: ['Schedule', CalendarDays, 'amber'],
  workspace: ['Workspace', PanelsTopLeft, 'teal'],
  post: ['Community', MessagesSquare, 'blue'],
  profile: ['Account', ShieldCheck, 'teal'],
  mine: ['Startups', Rocket, 'violet'],
}

// Refresh only the notification queries when someone reads an update.
export function useNotifications() {
  const { me, say } = useApp()
  const [revision, refresh] = useReducer((value) => value + 1, 0)
  const recent = useData(me ? feed + '?limit=5' : null, 30000, revision)
  async function markRead({ id, through }) {
    try {
      if (id) await call('/notifications/' + id + '/read', 'post')
      else if (through) await call('/notifications/read', 'post', { through })
      refresh()
    } catch (error) {
      say('Could not mark as read. ' + error.message)
    }
  }
  return { recent, refresh, revision, markRead }
}

function timeLabel(timestamp) {
  const minutes = Math.floor((Date.now() - Date.parse(timestamp)) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes + 'm ago'
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago'
  return new Date(timestamp).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kathmandu',
    ...(minutes >= 365 * 1440 && { year: 'numeric' }),
  })
}

function NoticeRow({ item, close }) {
  const { notifications } = useApp()
  const [label, Icon, tone] = categories[item.path.split(/[/?]/)[1]] || ['Update', BellRing, 'blue']
  const read = () => notifications.markRead({ id: item.id })
  return (
    <li className={'noticeRow' + (item.seen ? '' : ' isUnread')}>
      <Link
        className="noticeLink"
        to={item.path}
        onClick={() => {
          if (!item.seen) read()
          close?.()
        }}
      >
        <span className={'noticeIcon ' + tone}>
          <Icon aria-hidden="true" />
        </span>
        <span className="noticeCopy">
          <span className="noticeMeta">
            <span>{label}</span>
            <time dateTime={item.created_at} title={fmt(item.created_at) + ' NPT'}>
              {timeLabel(item.created_at)}
            </time>
            {!item.seen && <span className="noticeDot" role="img" aria-label="Unread" />}
          </span>
          <span className="noticeText">{item.body}</span>
        </span>
      </Link>
      {!close && !item.seen && (
        <button
          className="noticeTool markOne"
          title="Mark as read"
          aria-label={'Mark as read • ' + item.body}
          onClick={read}
        >
          <Check aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

function NoticeStatus({ state, unreadOnly, showAll }) {
  const { notifications } = useApp()
  if (state.error)
    return (
      <div className="noticeStatus" role="alert">
        <strong>Couldn't load notifications</strong>
        <button onClick={notifications.refresh}>Try again</button>
      </div>
    )
  if (!state.data)
    return (
      <p className="noticeStatus" role="status">
        Loading notifications…
      </p>
    )
  const Icon = unreadOnly ? CircleCheck : Bell
  return (
    <div className="noticeStatus" role="status">
      <span className="noticeIcon teal">
        <Icon aria-hidden="true" />
      </span>
      <strong>{unreadOnly ? 'You’re all caught up' : 'No notifications yet'}</strong>
      {unreadOnly ? (
        <button onClick={showAll}>View all notifications</button>
      ) : (
        <p>New updates will appear here.</p>
      )}
    </div>
  )
}

export function NotificationBell() {
  const {
    notifications: { recent, refresh },
  } = useApp()
  const { key, pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const container = useRef(null)
  const trigger = useRef(null)
  const count = recent.data?.unread || 0
  const close = () => setOpen(false)
  const dismiss = () => {
    close()
    trigger.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    setOpen(false)
  }, [key])
  useEffect(() => {
    if (!open) return
    function outside(event) {
      if (!container.current?.contains(event.target)) setOpen(false)
    }
    function escape(event) {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div className="noticeAnchor" ref={container}>
      <button
        type="button"
        className="noticeBell"
        ref={trigger}
        aria-label="Notifications"
        aria-expanded={open}
        aria-current={pathname === '/notifications' ? 'page' : undefined}
        aria-controls={open ? 'recent-notices' : undefined}
        aria-describedby={count ? 'notice-count' : undefined}
        onClick={() => {
          if (!open) refresh()
          setOpen(!open)
        }}
      >
        <Bell aria-hidden="true" />
        {!!count && (
          <span className="noticeBadge" id="notice-count" aria-label={count + ' unread'}>
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <section className="noticePopover" id="recent-notices" aria-label="Recent notifications">
          <div className="noticeHead">
            <h2>Notifications</h2>
            {!!count && <span className="noticePill">{count} unread</span>}
            <button className="noticeTool" aria-label="Close notifications" onClick={dismiss}>
              <X />
            </button>
          </div>
          <div className="noticePreview">
            {recent.data?.items.length ? (
              <ul>
                {recent.data.items.map((item) => (
                  <NoticeRow key={item.id} item={item} close={close} />
                ))}
              </ul>
            ) : (
              <NoticeStatus state={recent} />
            )}
          </div>
          <Link className="noticeMore" to="/notifications" onClick={close}>
            View more notifications <ArrowRight aria-hidden="true" />
          </Link>
        </section>
      )}
    </div>
  )
}

function NoticeGroups({ items }) {
  const today = day()
  const yesterday = dateInNepal(Date.now() - 86400000)
  const groups = { Today: [], Yesterday: [], Earlier: [] }
  for (const item of items) {
    const date = dateInNepal(item.created_at)
    groups[date === today ? 'Today' : date === yesterday ? 'Yesterday' : 'Earlier'].push(item)
  }
  return Object.entries(groups).map(([label, rows]) =>
    rows.length ? (
      <section className="noticeGroup" key={label}>
        <h2>{label}</h2>
        <ul>
          {rows.map((item) => (
            <NoticeRow key={item.id} item={item} />
          ))}
        </ul>
      </section>
    ) : null
  )
}

export function Notifications() {
  const {
    notifications: { revision, markRead },
  } = useApp()
  const [filter, setFilter] = useState('all')
  const [pages, setPages] = useState([])
  const heading = useRef(null)
  const before = pages.at(-1)
  const state = useData(
    feed + '?filter=' + filter + (before ? '&before=' + before : ''),
    30000,
    revision
  )
  const data = state.data
  const unreadOnly = filter === 'unread'
  const select = (next) => {
    setFilter(next)
    setPages([])
  }
  useEffect(() => {
    if (before && data?.items.length === 0) setPages((p) => p.slice(0, -1))
  }, [before, data])
  function pageTo(next) {
    setPages(next)
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  return (
    <div className="noticeCenter">
      <div className="noticeTitle">
        <h1 ref={heading} tabIndex={-1}>
          Notifications
        </h1>
        {!!data?.unread && (
          <button className="readAll" onClick={() => markRead({ through: data.latest })}>
            <CheckCheck aria-hidden="true" /> Mark all as read
          </button>
        )}
      </div>
      <div className="noticePanel card">
        <div className="noticeTabs" role="group" aria-label="Show notifications">
          <button aria-pressed={!unreadOnly} onClick={() => select('all')}>
            All
          </button>
          <button aria-pressed={unreadOnly} onClick={() => select('unread')}>
            Unread {data && <span className="noticePill">{data.unread}</span>}
          </button>
        </div>
        {data?.items.length ? (
          <NoticeGroups items={data.items} />
        ) : (
          <NoticeStatus state={state} unreadOnly={unreadOnly} showAll={() => select('all')} />
        )}
        {data && (before || data.more) && (
          <div className="noticePages">
            <button disabled={!before} onClick={() => pageTo(pages.slice(0, -1))}>
              <ChevronLeft />
              Newer
            </button>
            <span>Page {pages.length + 1}</span>
            <button disabled={!data.more} onClick={() => pageTo([...pages, data.items.at(-1).id])}>
              Older
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
