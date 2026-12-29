import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Camera, Trash2, ShieldCheck, Save as SaveIcon } from 'lucide-react'
import { useApp, Modal, Form, Action, Avatar, tags, trusted, stages } from './ui'

const fields = [
  'name',
  'heading',
  'city',
  'bio',
  'skills',
  'interests',
  'available',
  'hours',
  'focus',
  'achievements',
  'certificates',
]
const base = (me) => Object.fromEntries(fields.map((k) => [k, me[k]]))
export const preferences = {
  general: {
    tab: 'Work',
    title: 'Work preferences',
    focus: 'What I want to build',
    available: 'Open to invitations',
  },
  mentor: {
    tab: 'Mentoring',
    title: 'Mentoring',
    focus: 'How I can help',
    available: 'Open to session requests',
  },
  investor: {
    tab: 'Investing',
    title: 'Investment preferences',
    focus: 'Investment thesis',
    available: 'Open to introductions',
  },
}
const asNumber = (v) => (v === '' || v == null ? null : Number(v))

export function EditProfile({ start, close }) {
  const { me, run, categories } = useApp()
  const d = me.details || {}
  const { role } = me
  const info = preferences[role]
  const [page, setPage] = useState(start || 'Basics')
  const [error, setError] = useState('')
  const formRef = useRef()
  const {
    register: field,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm({
    defaultValues: {
      ...d,
      ...Object.fromEntries(
        ['name', 'heading', 'city', 'bio', 'interests', 'available', 'hours', 'focus'].map((k) => [
          k,
          me[k],
        ])
      ),
      languages: (d.languages || []).join(', '),
      skills: me.skills.join(', '),
      lookingFor: d.lookingFor || [],
      stages: d.stages || [],
    },
  })
  const controls = ['Basics', 'Skills & interests', info.tab]
  function pick(section) {
    setPage(section)
    formRef.current.querySelector('.editBody').scrollTop = 0
  }
  function select(key, title, options) {
    return (
      <label>
        {title}
        <select {...field(key)}>
          <option value="">Leave blank</option>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
    )
  }
  function choices(key, title, options) {
    return (
      <fieldset>
        <legend>{title}</legend>
        <div className="pf-choices">
          {options.map((x) => (
            <label key={x}>
              <input {...field(key)} type="checkbox" value={x} />
              {x}
            </label>
          ))}
        </div>
      </fieldset>
    )
  }
  function fail(message, section) {
    pick(section)
    setError(message)
  }
  async function submit(v) {
    setError('')
    const invalid = formRef.current.querySelector('input:invalid, textarea:invalid')
    if (invalid) {
      fail(invalid.validationMessage, invalid.closest('[data-page]').dataset.page)
      requestAnimationFrame(() => invalid.focus())
      return
    }
    if (!v.name.trim()) return fail('Enter your name.', 'Basics')
    const skills = tags(v.skills)
    const languages = tags(v.languages)
    if (skills.length > 30 || skills.some((x) => x.length > 65))
      return fail('Use up to 30 skills. Each can have up to 65 characters.', controls[1])
    if (languages.length > 12 || languages.some((x) => x.length > 45))
      return fail('Use up to 12 languages with 45 characters each.', controls[0])
    const details = {
      role,
      organization: v.organization,
      experience: asNumber(v.experience),
      languages,
      website: v.website.trim(),
      linkedin: v.linkedin.trim(),
    }
    if (role === 'general')
      Object.assign(details, {
        education: v.education,
        workMode: v.workMode,
        lookingFor: v.lookingFor,
      })
    else if (role === 'mentor')
      Object.assign(details, { stages: v.stages, sessionMode: v.sessionMode, duration: v.duration })
    else {
      const min = asNumber(v.ticketMin),
        max = asNumber(v.ticketMax)
      if (min != null && max != null && min > max)
        return fail('The minimum investment cannot exceed the maximum.', info.tab)
      Object.assign(details, {
        stages: v.stages,
        investorType: v.investorType,
        ticketMin: min,
        ticketMax: max,
      })
    }
    const next = {
      ...base(me),
      skills,
      details,
      interests: v.interests || [],
      hours: Number(v.hours),
    }
    for (const k of ['name', 'heading', 'bio', 'city', 'available', 'focus']) next[k] = v[k]
    await run('/me', 'patch', next, 'Profile saved', close)
  }
  return (
    <Modal title="Edit profile" close={close}>
      <form ref={formRef} className="pf-edit" noValidate onSubmit={handleSubmit(submit)}>
        <div className="editNav" role="group" aria-label="Edit section">
          {controls.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={page === t}
              onClick={() => {
                pick(t)
                setError('')
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="editBody">
          <section data-page={controls[0]} hidden={page !== controls[0]}>
            <label>
              Name
              <input {...field('name')} required maxLength={90} autoComplete="name" />
            </label>
            <label>
              Professional title
              <input
                {...field('heading')}
                maxLength={120}
                placeholder={
                  role === 'mentor'
                    ? 'Product mentor'
                    : role === 'investor'
                      ? 'Angel investor'
                      : 'Product designer'
                }
              />
            </label>
            <div className="pf-form-grid">
              <label>
                {role === 'investor' ? 'Fund or organization' : 'Organization'}
                <input {...field('organization')} maxLength={100} />
              </label>
              <label>
                City or district
                <input {...field('city')} maxLength={100} />
              </label>
            </div>
            <label>
              About
              <textarea
                {...field('bio')}
                rows={3}
                maxLength={1200}
                placeholder="Introduce yourself to the community."
              />
            </label>
            <div className="pf-form-grid">
              <label>
                Years of experience
                <input type="number" {...field('experience')} min={0} max={85} />
              </label>
              <label>
                Languages
                <input {...field('languages')} placeholder="Nepali, English" />
              </label>
            </div>
            {role === 'general' && (
              <label>
                Education
                <input {...field('education')} maxLength={150} />
              </label>
            )}
            <label>
              Website or portfolio
              <input
                type="url"
                {...field('website')}
                pattern="https://.+"
                placeholder="https://"
                maxLength={500}
              />
            </label>
            <label>
              LinkedIn profile
              <input
                type="url"
                {...field('linkedin')}
                pattern="https://.+"
                placeholder="https://www.linkedin.com/in/…"
                maxLength={500}
              />
            </label>
          </section>
          <section data-page={controls[1]} hidden={page !== controls[1]}>
            <label>
              Skills, separated by commas
              <textarea
                {...field('skills')}
                placeholder="Market research, Product design"
                rows={2}
              />
            </label>
            {choices(
              'interests',
              role === 'general' ? 'Interests for matching' : 'Industries of interest',
              categories
            )}
            {role === 'general' && (
              <small>These interests are also used in the Opportunities filter.</small>
            )}
          </section>
          <section data-page={info.tab} hidden={page !== info.tab}>
            <label className="row">
              <input type="checkbox" {...field('available')} />
              {info.available}
            </label>
            {role !== 'investor' && (
              <label>
                Available hours per week
                <input {...field('hours')} type="number" min="0" max="100" />
              </label>
            )}
            {role === 'general' ? (
              <>
                {choices('lookingFor', 'Interested in', [
                  'Co-founder',
                  'Team member',
                  'Paid work',
                  'Equity roles',
                  'Project collaboration',
                ])}
                {select('workMode', 'Work arrangement', [
                  'Remote',
                  'On-site',
                  'Hybrid',
                  'Flexible',
                ])}
              </>
            ) : (
              <>
                {role === 'mentor' ? (
                  <div className="pf-form-grid">
                    {select('sessionMode', 'Session format', [
                      'Online',
                      'In person',
                      'Online or in person',
                    ])}
                    {select('duration', 'Typical session', [
                      '15 minutes',
                      '30 minutes',
                      '45 minutes',
                      '60 minutes',
                      'Flexible',
                    ])}
                  </div>
                ) : (
                  <>
                    {select('investorType', 'Investor type', [
                      'Angel investor',
                      'Venture fund',
                      'Syndicate',
                      'Corporate investor',
                      'Family office',
                      'Other',
                    ])}
                    <div className="pf-form-grid">
                      <label>
                        Minimum (NPR)
                        <input type="number" min={1} max={1e12} {...field('ticketMin')} />
                      </label>
                      <label>
                        Maximum (NPR)
                        <input type="number" min={1} max={1e12} {...field('ticketMax')} />
                      </label>
                    </div>
                    <small>
                      Only add an investment range if you want members to see it. You can leave both
                      amounts blank.
                    </small>
                  </>
                )}
                {choices(
                  'stages',
                  role === 'mentor' ? 'Stages I support' : 'Preferred startup stages',
                  stages
                )}
              </>
            )}
            <label>
              {info.focus}
              <textarea {...field('focus')} maxLength={240} rows={3} />
            </label>
          </section>
        </div>
        {error && (
          <span className="error" role="alert">
            {error}
          </span>
        )}
        <div className="pf-edit-footer">
          <small>Shared with signed-in members. Only your name is required.</small>
          <button className="primary" disabled={isSubmitting}>
            <SaveIcon />
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function PhotoEditor({ close }) {
  const { me, run } = useApp()
  const [file, setFile] = useState(null),
    [preview, setPreview] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  useEffect(() => {
    if (!file) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  function select(e) {
    const next = e.target.files?.[0]
    if (!next) return
    let problem = ''
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(next.type))
      problem = 'Choose a JPG, PNG or WebP image.'
    if (next.size > 5 * 1024 * 1024) problem = 'Choose a picture smaller than 5 MB.'
    setError(problem)
    setFile(problem ? null : next)
    e.target.value = ''
  }
  async function save() {
    if (!file || busy) return
    const data = new FormData()
    data.append('file', file)
    setBusy(true)
    await run('/me/photo', 'post', data, 'Photo saved', close)
    setBusy(false)
  }
  return (
    <Modal title="Profile photo" close={close}>
      <div className="pf-photo-editor">
        <div className="pf-preview">
          {preview ? (
            <img
              alt="Profile preview"
              src={preview}
              onError={() => {
                setError('This image could not be opened. Choose another picture.')
                setFile(null)
              }}
            />
          ) : (
            <Avatar p={me} />
          )}
        </div>
        <b>{me.name}</b>
        <small>Choose a JPG, PNG or WebP up to 5 MB. A centered face works best.</small>
        <label className="btn">
          <Camera />
          {preview ? 'Choose another photo' : 'Choose a photo'}
          <input
            aria-label="Choose a profile photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={select}
            disabled={busy}
          />
        </label>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
      </div>
      <div className="row between">
        {me.has_avatar ? (
          <Action
            className="plain danger"
            disabled={busy}
            to="/me/photo"
            method="delete"
            confirm="Remove your profile photo?"
            message="Photo removed"
            after={close}
          >
            <Trash2 /> Remove photo
          </Action>
        ) : (
          <button onClick={close}>Cancel</button>
        )}
        <button className="primary" onClick={save} disabled={!preview || busy}>
          {busy ? 'Saving…' : 'Save photo'}
        </button>
      </div>
    </Modal>
  )
}
export function CredentialEditor({ kind, index, close }) {
  const { me, run } = useApp(),
    cert = kind === 'certificates',
    item = me[kind][index]
  async function save(v, remove = false) {
    const items = [...me[kind]]
    if (remove) items.splice(index, 1)
    else {
      const entry = { ...v, year: Number(v.year) }
      if (item) items[index] = entry
      else items.unshift(entry)
    }
    await run('/me', 'patch', { ...base(me), [kind]: items }, 'Profile saved', close)
  }
  return (
    <Modal title={(item ? 'Edit ' : 'Add ') + (cert ? 'certificate' : 'achievement')} close={close}>
      <Form
        initial={item || { year: new Date().getFullYear() }}
        fields={[
          [
            'title',
            cert ? 'Certificate name' : 'Achievement title',
            'text',
            false,
            { maxLength: 120 },
          ],
          [
            'org',
            cert ? 'Issued by' : 'Project or organization',
            'text',
            false,
            { maxLength: 120 },
          ],
          ['year', 'Year', 'number', false, { min: 1900, max: new Date().getFullYear() }],
          ['description', 'Details', 'area', true, { maxLength: 600 }],
          ['url', 'Public link (HTTPS)', 'url', true, { pattern: 'https://.+', maxLength: 500 }],
        ]}
        save={save}
      >
        <small>Only share links meant for other members. Credentials are self-reported.</small>
      </Form>
      {item && (
        <button className="danger" onClick={() => confirm('Remove this entry?') && save({}, true)}>
          <Trash2 /> Remove entry
        </button>
      )}
    </Modal>
  )
}
export function ReviewPanel({ close }) {
  const { me, run } = useApp()
  const approved = trusted(me),
    status = approved
      ? 'Approved'
      : me.status === 'approved'
        ? 'Expired'
        : me.status === 'new'
          ? 'Not submitted'
          : me.status[0].toUpperCase() + me.status.slice(1)
  return (
    <Modal title="Account verification" close={close}>
      <h3>
        <ShieldCheck /> {status}
      </h3>
      <p>
        {me.review_note ||
          (approved
            ? 'An administrator has approved this profile.'
            : me.status === 'pending'
              ? 'An administrator will review your request.'
              : me.role === 'general'
                ? 'Request approval before fundraising.'
                : 'Submit a photo and identity document for staff review. You can also add professional references.')}
      </p>
      {me.status === 'pending' && (
        <Action
          to="/me/verification"
          method="delete"
          confirm="Withdraw this request and delete its photos?"
          after={close}
          message="Review withdrawn"
        >
          Withdraw request
        </Action>
      )}
      {!approved && me.status !== 'pending' && <ProofForm close={close} />}
    </Modal>
  )
}
function ProofForm({ close }) {
  const { run } = useApp()
  const [error, set] = useState(''),
    [busy, wait] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    for (const key of ['portrait', 'citizenship', 'passport', 'license']) {
      const file = fd.get(key)
      if (!file?.size) fd.delete(key)
      else if (file.size > 5 * 1024 * 1024) return set('Each image must be 5 MB or smaller.')
    }
    if (
      !fd.has('portrait') ||
      (!fd.has('citizenship') && !fd.has('passport') && !fd.has('license'))
    )
      return set('Please include a passport-size photo and at least one ID.')
    set('')
    wait(true)
    await run('/me/verification', 'post', fd, 'Request sent', close)
    wait(false)
  }
  const photo = (key, label, required = false) => (
    <label className="proofUpload">
      {label}
      <input type="file" name={key} required={required} accept="image/jpeg,image/png,image/webp" />
    </label>
  )
  return (
    <form className="stack identityForm" onSubmit={submit}>
      <small>
        Use clear JPG, PNG or WebP images, up to 5 MB each. Your verification photo is separate from
        your public profile picture.
      </small>
      {photo('portrait', 'Passport-size photo', true)}
      <fieldset className="stack">
        <legend>Identity document · choose at least one</legend>
        {photo('citizenship', 'Citizenship certificate')}
        {photo('passport', 'Passport')}
        {photo('license', 'Driving licence')}
      </fieldset>
      <label>
        Experience, references or public links (optional)
        <textarea
          name="evidence"
          rows="2"
          maxLength={1500}
          placeholder="Keep identity numbers out of this field."
        />
      </label>
      <div className="notice">
        <b>Private review</b>
        <p>
          Only administrators can open these photos. We delete them after a decision or withdrawal.
          Pending files expire after seven days.
        </p>
      </div>
      <label className="row">
        <input type="checkbox" required /> I agree to share these images for identity review.
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? 'Submitting…' : 'Request review'}
      </button>
    </form>
  )
}
