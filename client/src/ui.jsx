import { createContext, useContext, useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { X, Bookmark, ArrowRight, BadgeCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
const api = axios.create({ baseURL: '/api/v1', headers: { 'x-nexus': '1' }, timeout: 25000 })
let token,
  profile,
  refreshing,
  epoch = 0
const channel = window.BroadcastChannel ? new BroadcastChannel('nx-session') : null
channel?.addEventListener('message', () => {
  token = null
  location.replace('/')
})
function remember(data) {
  token = data?.token
  profile = data?.profile
  epoch++
}
export function session(data) {
  remember(data)
  channel?.postMessage('context-changed')
}
export async function refresh() {
  if (!refreshing) {
    const start = epoch
    const run = () =>
      api.post('/auth/refresh').then(({ data }) => {
        if (start !== epoch) throw Error('Session changed')
        if (profile && data.data.profile !== profile) {
          location.replace('/')
          throw Error('Account changed.')
        }
        token = data.data.token
        profile = data.data.profile
      })
    refreshing = (navigator.locks ? navigator.locks.request('nx-refresh', run) : run()).finally(
      () => (refreshing = null)
    )
  }
  return refreshing
}
export async function call(url, method = 'get', body, retry = true, download = false) {
  const start = epoch
  try {
    const res = await api({
      url,
      method,
      data: body,
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      responseType: download ? 'blob' : 'json',
    })
    if (start !== epoch) throw Error('Session changed.')
    return download ? res.data : res.data.data
  } catch (e) {
    if (
      e.response?.status === 401 &&
      token &&
      retry &&
      (!url.startsWith('/auth/') ||
        ['/auth/switch', '/auth/roles', '/auth/logout-all'].includes(url))
    ) {
      try {
        await refresh()
      } catch {
        remember()
        location.replace('/login')
        throw Error('Please sign in')
      }
      return call(url, method, body, false, download)
    }
    throw Error(
      e.response?.data?.error?.message ||
        (e.response?.status === 429
          ? 'Please slow down and retry in a minute.'
          : download
            ? 'File unavailable or sharing expired.'
            : e.message)
    )
  }
}
export const Context = createContext(null),
  useApp = () => useContext(Context)
export const roles = {
  general: 'General user',
  mentor: 'Mentor',
  investor: 'Investor',
  admin: 'Admin',
}
export const stages = [
  'Idea',
  'Research and Validation',
  'Prototype',
  'MVP Development',
  'Market Launch',
  'Growth',
]
export const fmt = (t) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kathmandu',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(t))
export const day = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kathmandu' }).format(new Date())
export const npr = (n) => 'NPR ' + Number(n).toLocaleString('en-IN')
export const tags = (v) => [
  ...new Set(
    (v || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  ),
]
export const urlParams = (o) => new URLSearchParams(o).toString()
export const trusted = (p) =>
  p?.approved ||
  (p?.status === 'approved' && (!p.expires_at || Date.parse(p.expires_at) > Date.now()))
export function useData(url, interval) {
  const app = useApp(),
    [value, set] = useState({})
  useEffect(() => {
    let active = true
    if (!url) return
    const run = () =>
      call(url)
        .then((data) => active && set({ url, data }))
        .catch((e) => active && set({ url, error: e.message }))
    run()
    const t = interval
      ? setInterval(() => {
          if (!document.hidden) run()
        }, interval)
      : null
    return () => {
      active = false
      clearInterval(t)
    }
  }, [url, app?.revision, interval, app?.me?.id])
  return value.url === url ? value : {}
}
export function Result({ state, children, empty = 'Nothing here yet.' }) {
  if (state.error)
    return (
      <p className="error" role="alert">
        {state.error}
      </p>
    )
  if (state.data === undefined)
    return (
      <p className="muted" role="status">
        Loading…
      </p>
    )
  if (Array.isArray(state.data) && !state.data.length) return <div className="empty">{empty}</div>
  return children(state.data)
}
export function Modal({ title, children, close }) {
  const { toast } = useApp()
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-labelledby="modal-title"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="row between modalHead">
          <h2 id="modal-title">{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {toast && (
          <p role="status" className="notice">
            {toast}
          </p>
        )}
        {children}
      </div>
    </dialog>
  )
}
export function Form({ fields, initial = {}, submit = 'Save changes', save, children }) {
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm({ defaultValues: initial })
  const [err, error] = useState('')
  return (
    <form
      className="stack"
      onSubmit={handleSubmit(async (values) => {
        try {
          error('')
          await save(values)
        } catch (e) {
          error(e.message)
        }
      })}
    >
      {fields.map(([key, label, type = 'text', optional = false, props = {}]) => {
        const input = { ...register(key), required: !optional, ...props }
        if (type === 'many')
          return (
            <fieldset key={key}>
              <legend>{label}</legend>
              <div className="row">
                {props.options.map((v) => (
                  <label className="row skill" key={v}>
                    <input type="checkbox" value={v} {...register(key)} />
                    {v}
                  </label>
                ))}
              </div>
            </fieldset>
          )
        if (type === 'check')
          return (
            <label key={key} className="row">
              <input type="checkbox" {...register(key)} />
              {label}
            </label>
          )
        return (
          <label key={key}>
            {label}
            {Array.isArray(type) ? (
              <select {...input}>
                <option value="">Select…</option>
                {type.map((t) => {
                  const [v, l] = Array.isArray(t) ? t : [t, t]
                  return (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  )
                })}
              </select>
            ) : type === 'area' ? (
              <textarea rows={3} {...input} />
            ) : (
              <input type={type} {...input} />
            )}
          </label>
        )
      })}
      {children}
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      <button className="primary" disabled={isSubmitting}>
        {isSubmitting ? 'Saving…' : submit}
      </button>
    </form>
  )
}
export function Action({
  to,
  method = 'post',
  body,
  children,
  confirm: question,
  after,
  message = 'Saved',
  ...props
}) {
  const { run } = useApp(),
    [busy, set] = useState(false)
  return (
    <button
      {...props}
      disabled={busy || props.disabled}
      onClick={async () => {
        if (question && !window.confirm(question)) return
        set(true)
        await run(to, method, body, message, after)
        set(false)
      }}
    >
      {children}
    </button>
  )
}
export function Save({ kind, id }) {
  const { saved } = useApp(),
    on = saved.some((b) => b.kind === kind && b.target === id)
  return (
    <Action
      className="icon"
      aria-label={on ? 'Remove bookmark' : 'Save for later'}
      title={on ? 'Remove bookmark' : 'Save for later'}
      to="/saved"
      body={{ kind, target: id, on: !on }}
      message={on ? 'Removed' : 'Saved'}
    >
      <Bookmark fill={on ? 'currentColor' : 'none'} />
    </Action>
  )
}
export function Avatar({ p }) {
  const { me } = useApp()
  const [image, set] = useState('')
  useEffect(() => {
    let active = true,
      url
    set('')
    if (p.has_avatar)
      call('/people/' + p.id + '/photo', 'get', null, true, true)
        .then((blob) => {
          if (active) set((url = URL.createObjectURL(blob)))
        })
        .catch(() => {})
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [p.id, p.has_avatar, me?.id === p.id ? me : null])
  if (image)
    return (
      <span className="avatar">
        <img src={image} alt="" />
      </span>
    )
  return (
    <span className={'avatar tone' + (p.id % 4)}>
      {p.name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase()}
    </span>
  )
}
export function Name({ p }) {
  return (
    <Link className="identity" to={'/people/' + p.id}>
      <Avatar p={p} />
      <span>
        <b>
          {p.name}
          {trusted(p) && <BadgeCheck className={'badge ' + p.role} aria-label="Approved" />}
        </b>
        <small>
          {p.heading || roles[p.role]}
          {p.city ? ' · ' + p.city : ''}
        </small>
      </span>
    </Link>
  )
}
export function Heading({ title, sub, children }) {
  return (
    <header className="row between page">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </header>
  )
}
export function Filter({ label, value, options, change, placeholder }) {
  return (
    <label>
      {label}
      {options ? (
        <select value={value || ''} onChange={(e) => change(e.target.value)}>
          <option value="">{placeholder || 'Any'}</option>
          {options.map((o) => (
            <option
              key={o[0] === undefined ? o : Array.isArray(o) ? o[0] : o}
              value={Array.isArray(o) ? o[0] : o}
            >
              {Array.isArray(o) ? o[1] : o}
            </option>
          ))}
        </select>
      ) : (
        <input
          type="search"
          value={value || ''}
          placeholder={placeholder}
          onChange={(e) => change(e.target.value)}
        />
      )}
    </label>
  )
}
export function Tabs({ values, value, onChange }) {
  return (
    <div className="tabs">
      {values.map((x) => (
        <button key={x} aria-pressed={x === value} onClick={() => onChange(x)}>
          {x}
        </button>
      ))}
    </div>
  )
}
export function SecureImage({ src, alt }) {
  const [url, set] = useState(''),
    [failed, fail] = useState(false)
  useEffect(() => {
    let active = true,
      local
    call(src, 'get', null, true, true)
      .then((b) => {
        if (active) set((local = URL.createObjectURL(b)))
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
      if (local) URL.revokeObjectURL(local)
    }
  }, [src])
  return failed ? (
    <p role="alert">File unavailable. Check sharing permissions.</p>
  ) : url ? (
    <img className="photo" src={url} alt={alt} />
  ) : (
    <p>Opening…</p>
  )
}
export function Pager({ size, offset, change }) {
  return (
    <div className="row">
      {offset > 0 && <button onClick={() => change(offset - 40)}>Previous</button>}
      {size === 40 && (
        <button onClick={() => change(offset + 40)}>
          Next page <ArrowRight />
        </button>
      )}
    </div>
  )
}
