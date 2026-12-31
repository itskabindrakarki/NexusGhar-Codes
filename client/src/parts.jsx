import { Link } from 'react-router-dom'
import {
  Sprout,
  Building2,
  Star,
  Dumbbell,
  Rocket,
  HeartPulse,
  Wallet,
  GraduationCap,
  Cpu,
  Mountain,
  Leaf,
  PackageOpen,
  Circle,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react'
import { useState, useEffect } from 'react'
import { useApp, day, call } from './ui'

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
export const dateInNepal = (t) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kathmandu' }).format(new Date(t))
export const longDate = () =>
  new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kathmandu',
  })
export const shortDate = (str) =>
  !str
    ? 'No due date'
    : new Date(str + 'T00:00Z').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      })
export const prettyDate = (d) =>
  !d
    ? 'No due date'
    : d === day()
      ? 'Today'
      : Date.parse(d) - Date.parse(day()) === 86400000
        ? 'Tomorrow'
        : shortDate(d)

const icons = [
  [/agri|farm/i, Sprout, 1],
  [/sport|fitness|gym/i, Dumbbell, 0],
  [/health|med/i, HeartPulse, 3],
  [/fin|bank/i, Wallet, 4],
  [/educ|learn/i, GraduationCap, 2],
  [/tech|soft|digital/i, Cpu, 2],
  [/travel|tour/i, Mountain, 4],
  [/eco|green|energy/i, Leaf, 1],
  [/commerce|retail/i, PackageOpen, 3],
]
export function MentorScore({ person: p }) {
  const total = Number(p.review_count || 0)
  return (
    <Link
      to={'/people/' + p.id + (total ? '?tab=overview#mentor-reviews' : '')}
      className={'mentorScore' + (total ? '' : ' unrated')}
    >
      <Star aria-hidden="true" />
      {total ? (
        <>
          <strong>{Number(p.rating).toFixed(1)}</strong>
          <span>/ 5</span>
          <small>{plural(total, 'rating')}</small>
        </>
      ) : (
        <>
          <strong>New mentor</strong>
          <small>No ratings yet</small>
        </>
      )}
    </Link>
  )
}
export function BrandImage({ path, alt, fallback }) {
  const [file, set] = useState()
  useEffect(() => {
    let active = true,
      local
    call(path, 'get', null, true, true)
      .then((image) => {
        if (active) set({ path, src: (local = URL.createObjectURL(image)) })
      })
      .catch(() => {})
    return () => {
      active = false
      if (local) URL.revokeObjectURL(local)
    }
  }, [path])
  return file?.path === path ? <img src={file.src} alt={alt} /> : fallback
}
export function Emblem({ s, size = 43, source = 'startups' }) {
  const [, Icon, i] = icons.find(([test]) => test.test(`${s.name} ${s.category}`)) || [
    null,
    s.is_company ? Building2 : Rocket,
    (s.id || 0) % 5,
  ]
  return (
    <span
      style={{ width: size, height: size }}
      className={'emblem emblem' + i + (s.logo_version ? ' brandMark' : '')}
    >
      {s.logo_version ? (
        <BrandImage
          path={'/' + source + '/' + s.id + '/logo?v=' + s.logo_version}
          alt={s.name + ' logo'}
          fallback={<Icon />}
        />
      ) : (
        <Icon aria-hidden="true" />
      )}
    </span>
  )
}
export function Panel({ title, link, to, children, extra, className = '' }) {
  return (
    <section className={'card panel ' + className}>
      <div className="panelTop">
        <h2>{title}</h2>
        {to ? (
          <Link to={to} className="smallLink">
            {link || 'View all'}
          </Link>
        ) : (
          extra
        )}
      </div>
      {children}
    </section>
  )
}
export function Line({ to, icon, title, sub, after, children }) {
  const Box = to ? Link : 'div'
  return (
    <Box className="panelLine" to={to}>
      {icon}
      <div className="lineInfo">
        <strong>{title}</strong>
        {sub && <small>{sub}</small>}
        {children}
      </div>
      {after || (to && <ChevronRight className="chevy" />)}
    </Box>
  )
}
export function Quiet({ to, action, children }) {
  return (
    <div className="quiet">
      <p>{children}</p>
      {to && (
        <Link className="smallLink" to={to}>
          {action}
        </Link>
      )}
    </div>
  )
}
export function Metrics({ rows }) {
  return (
    <div className="numbers">
      {rows.map(([title, total, to, Icon], i) => (
        <Link key={title} className="card metric" to={to}>
          <span className={'metricIcon color' + i}>
            <Icon />
          </span>
          <div>
            <span>{title}</span>
            <b>{total ?? '–'}</b>
          </div>
        </Link>
      ))}
    </div>
  )
}
export function Tick({ item, personal = false }) {
  const { run } = useApp()
  const done = personal ? item.done : item.state === 'done',
    Icon = done ? CheckCircle2 : Circle
  return (
    <button
      type="button"
      className={'tickBtn ' + (done ? 'checked' : '')}
      aria-label={(done ? 'Reopen ' : 'Complete ') + item.title}
      onClick={() =>
        run(
          (personal ? '/todos/' : '/work/') + item.id,
          'patch',
          personal ? { done: !done } : { state: done ? 'open' : 'done' },
          done ? 'Reopened' : 'Completed'
        )
      }
    >
      <Icon />
    </button>
  )
}
