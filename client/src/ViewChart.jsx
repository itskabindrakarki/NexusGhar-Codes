import { useId, useState } from 'react'
import { day } from './ui'
import { shortDate, Panel, plural } from './parts'

export function dates(period, today = day()) {
  return Array.from({ length: period }, (_, i) =>
    new Date(Date.parse(today) + (i + 1 - period) * 86400000).toISOString().slice(0, 10)
  )
}
export function Period({ period, set }) {
  return (
    <div className="period" role="group" aria-label="Date range">
      {[7, 30].map((n) => (
        <button key={n} aria-pressed={period === n} onClick={() => set(n)}>
          {n} days
        </button>
      ))}
    </div>
  )
}
export function Graph({ days, values, line = false }) {
  const [hover, point] = useState(null),
    id = useId().replaceAll(':', ''),
    n = values.length,
    steps = line ? 5 : 4,
    max = steps * Math.max(1, Math.ceil(Math.max(...values) / steps))
  const left = max < 1000 ? 35 : 51,
    span = 515 - left,
    slot = span / (line ? n - 1 : n),
    x = (i) => left + slot * (i + (line ? 0 : 0.5)),
    y = (v) => 175 - (157 * v) / max
  const ticks =
    n === 7 ? [0, 1, 2, 3, 4, 5, 6] : line ? [0, 5, 10, 15, 20, 25, 29] : [0, 5, 11, 17, 23, 29]
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' '),
    desc = (i) => shortDate(days[i]) + ' · ' + plural(values[i], line ? 'account' : 'view')
  const index = hover != null && hover < n ? hover : null
  return (
    <div className="chartArea">
      <svg
        className="chartPlot"
        viewBox="0 0 540 210"
        role="img"
        aria-label={
          line
            ? `Cumulative accounts, from ${values[0]} to ${values.at(-1)} in ${n} days`
            : `Daily views, ${values.reduce((a, v) => a + v, 0)} in ${n} days`
        }
        tabIndex="0"
        onMouseLeave={() => point(null)}
        onBlur={() => point(null)}
        onFocus={() => point(n - 1)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') point(null)
          if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault()
            point(
              Math.min(n - 1, Math.max(0, (index ?? n - 1) + (e.key === 'ArrowRight' ? 1 : -1)))
            )
          }
        }}
      >
        <desc>{values.map((_, i) => desc(i)).join(', ')}</desc>
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="var(--ng-teal)" stopOpacity=".26" />
            <stop offset="1" stopColor="var(--ng-teal)" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {Array.from({ length: steps + 1 }, (_, i) => (i * max) / steps).map((v) => (
          <g key={v}>
            <path d={`M${left} ${y(v)}h${span}`} stroke="var(--ng-line)" strokeDasharray="4 4" />
            <text textAnchor="end" x={left - 10} y={y(v) + 4}>
              {v.toLocaleString('en', { notation: 'compact' })}
            </text>
          </g>
        ))}
        {line && (
          <>
            <polygon points={`${left},175 ${points} 515,175`} fill={`url(#${id})`} />
            <polyline
              points={points}
              stroke="var(--ng-teal)"
              fill="none"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
        {values.map((v, i) => (
          <g key={i}>
            {line ? (
              <circle
                cx={x(i)}
                cy={y(v)}
                r={i === index || i === n - 1 ? 5 : ticks.includes(i) ? 3.5 : 2.8}
                stroke="var(--ng-teal)"
                strokeWidth="2"
                fill={ticks.includes(i) || i === index ? 'white' : 'var(--ng-teal)'}
              />
            ) : (
              <rect
                x={x(i) - slot * 0.33}
                y={y(v)}
                width={slot * 0.66}
                height={175 - y(v)}
                rx={4}
                fill={index === i || i === n - 1 ? 'var(--ng-teal-hover)' : 'var(--ng-chart-bar)'}
              />
            )}
            {ticks.includes(i) && (
              <text x={x(i)} y={201} textAnchor="middle">
                {n === 7
                  ? new Date(days[i]).toLocaleDateString('en-GB', {
                      weekday: 'short',
                      timeZone: 'UTC',
                    })
                  : shortDate(days[i])}
              </text>
            )}
            <rect
              x={x(i) - slot / 2}
              y="0"
              width={slot}
              height={183}
              fill="transparent"
              onPointerMove={() => point(i)}
              onPointerDown={() => point(i)}
            />
          </g>
        ))}
      </svg>
      {index !== null && (
        <span
          className="chartTip"
          role="status"
          style={{ left: `${Math.max(23, Math.min(77, (100 * x(index)) / 540))}%` }}
        >
          {desc(index)}
        </span>
      )}
    </div>
  )
}

export function AccountCharts({ registrations }) {
  const [period, set] = useState(30),
    days = dates(period)
  const sum = (rows) => rows.reduce((a, r) => a + r.total, 0)
  const total = sum(registrations),
    values = days.map((d) => sum(registrations.filter((r) => r.day <= d)))
  const types = [
    ['general', 'General users', 'var(--ng-role-general)'],
    ['mentor', 'Mentors', 'var(--ng-role-mentor)'],
    ['investor', 'Investors', 'var(--ng-role-investor)'],
  ]
  let at = 0
  const rows = types.map(([role, label, color]) => {
    const count = sum(registrations.filter((r) => r.role === role)),
      pct = (100 * count) / (total || 1),
      start = at
    at += pct
    return { label, color, count, pct, segment: `${color} ${start}% ${at}%` }
  })
  return (
    <>
      <Panel title="Account growth" className="growth" extra={<Period period={period} set={set} />}>
        <Graph key={period} days={days} values={values} line />
      </Panel>
      <Panel title="Account mix" to="/admin/accounts" className="mix">
        <div
          className="ring"
          role="img"
          aria-label={plural(total, 'account') + ' by first registered role'}
          style={{
            background: total
              ? 'conic-gradient(' + rows.map((r) => r.segment).join(',') + ')'
              : '#e6edf1',
          }}
        >
          <div>
            <b>{total}</b>
            <small>Accounts</small>
          </div>
        </div>
        <div className="mixRows">
          {rows.map((r) => (
            <div key={r.label}>
              <i style={{ background: r.color }} />
              {r.label}
              <b>{r.count}</b>
              <small>{Math.round(r.pct)}%</small>
            </div>
          ))}
        </div>
      </Panel>
    </>
  )
}
