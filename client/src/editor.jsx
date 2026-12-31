import { BrandImage } from './parts'
import { useState, useEffect, useRef } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { Lock, Trash2, Upload, ImageIcon } from 'lucide-react'
import { useApp, useData, Result, Heading, stages, trusted } from './ui'

const blank = {
  name: '',
  category: '',
  city: '',
  stage: 'Idea',
  summary: '',
  solution: '',
  problem: '',
  visibility: 'private',
  audience: ['general', 'mentor', 'investor'],
  funding: false,
  goal: 0,
  showcase: false,
  reason: '',
}
const steps = ['Basics', 'Goals', 'Visibility']
export function Editor() {
  const { id } = useParams()
  const state = useData(id ? '/startups/' + id : '/my-draft')
  return <Result state={state}>{(data) => <Wizard key={id || 'new'} id={id} data={data} />}</Result>
}
export function LogoUpload({ file, existing, choose, label = 'Startup logo' }) {
  const input = useRef()
  const [preview, set] = useState(),
    [error, warn] = useState('')
  useEffect(() => {
    if (!file) {
      set(null)
      return
    }
    const url = URL.createObjectURL(file)
    set(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const has = file || existing
  function select(e) {
    const next = e.target.files[0]
    e.target.value = ''
    if (!next) return
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(next.type) ||
      next.size > 5 * 1024 * 1024
    )
      return warn('Choose a JPG, PNG or WebP up to 5 MB.')
    warn('')
    choose(next)
  }
  return (
    <div className="logoField">
      <div className="logoPreview">
        {preview ? (
          <img
            src={preview}
            alt="Logo preview"
            onError={() => {
              warn('This image could not be read.')
              choose(undefined)
            }}
          />
        ) : existing ? (
          <BrandImage
            path={existing}
            alt={'Current ' + label.toLowerCase()}
            fallback={<ImageIcon />}
          />
        ) : (
          <ImageIcon />
        )}
      </div>
      <div>
        <strong>{label}</strong> <small>Optional</small>
        <small className="logoHelp">Square JPG, PNG or WebP · Up to 5 MB</small>
        <input
          hidden
          style={{ display: 'none' }}
          type="file"
          ref={input}
          aria-label={label}
          accept="image/jpeg,image/png,image/webp"
          onChange={select}
        />
        <div className="row">
          <button type="button" onClick={() => input.current.click()}>
            <Upload />
            {has ? 'Change logo' : 'Upload logo'}
          </button>
          {has && (
            <button
              type="button"
              className="plain"
              onClick={() => {
                choose(null)
                warn('')
              }}
            >
              Remove logo
            </button>
          )}
        </div>
        {error && (
          <small role="alert" className="error">
            {error}
          </small>
        )}
      </div>
    </div>
  )
}
function Wizard({ id, data }) {
  const { me, run, categories } = useApp(),
    navigate = useNavigate()
  const [step, go] = useState(0),
    [busy, lock] = useState(false),
    [error, warn] = useState('')
  const [logo, choose] = useState()
  const existing =
    logo !== undefined
      ? null
      : id && data.logo_version
        ? '/startups/' + id + '/logo?v=' + data.logo_version
        : !id && data.has_logo
          ? '/my-draft/logo?v=' + data.version
          : null
  function payload(values) {
    if (!logo) return logo === null ? { ...values, removeLogo: true } : values
    const form = new FormData()
    form.append('values', JSON.stringify(values))
    form.append('logo', logo)
    return form
  }
  const [version, rev] = useState(data.version || 0)
  const [v, set] = useState(() =>
    id
      ? Object.fromEntries(Object.keys(blank).map((k) => [k, data[k] ?? blank[k]]))
      : { ...blank, city: me.city || '', ...data.draft }
  )
  if (id && (data.owner_id !== me.id || data.archived))
    return <p>Only the owner of an active startup can edit it.</p>
  const update = (patch) => {
    set((prev) => ({ ...prev, ...patch }))
    warn('')
  }
  const bind = (k, len) => ({
    value: v[k],
    required: true,
    maxLength: len,
    onChange: (e) => update({ [k]: e.target.value }),
  })
  function move(n) {
    go(n)
    warn('')
    window.scrollTo(0, 0)
  }
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const action = e.nativeEvent.submitter?.value
    const body = { ...v, goal: Number(v.goal) || 0 }
    if (action === 'draft') {
      lock(true)
      const stored = await run(
        '/my-draft',
        'post',
        payload({ draft: body, version }),
        'Draft saved privately'
      )
      if (stored) {
        rev(stored.version)
        navigate('/mine')
      }
      lock(false)
      return
    }
    if (!step && (!v.name.trim() || !v.city.trim() || !v.summary.trim()))
      return warn('Complete the startup name, location and summary.')
    if (step === 1 && !v.solution.trim())
      return warn('Describe your solution. You can restrict access on the next step.')
    if (step === 1 && !v.audience.length) return warn('Select at least one audience.')
    if (step < 2) return move(step + 1)
    if (
      id &&
      !confirm(
        'Save changes? Narrowing visibility can close connections. Changing the solution or disabling funding revokes confidential sharing.'
      )
    )
      return
    lock(true)
    await run(
      id ? '/startups/' + id : '/startups',
      id ? 'patch' : 'post',
      payload(id ? body : { ...body, draftVersion: version }),
      'Startup saved',
      (result) => navigate('/startup/' + result.id)
    )
    lock(false)
  }
  async function discard() {
    if (!confirm('Delete your saved draft?')) return
    const result = await run('/my-draft', 'delete', { version }, 'Draft deleted')
    if (result) {
      rev(0)
      choose(null)
      set({ ...blank, city: me.city || '' })
      move(0)
    }
  }
  return (
    <div className="stack wizardPage">
      <Heading
        title={id ? 'Edit startup' : 'Create a startup'}
        sub={
          id
            ? 'Update the information visible to your audience.'
            : 'Your personal profile stays the same. You’ll manage this startup as its founder.'
        }
      />
      <div className="wizardWidth">
        <ol className="wizardSteps">
          {steps.map((s, i) => (
            <li
              key={s}
              aria-current={step === i ? 'step' : undefined}
              className={i <= step ? 'past' : ''}
            >
              <b>{i + 1}</b>
              {s}
            </li>
          ))}
        </ol>
        <form id="startupWizard" className="card stack wizardCard" onSubmit={submit}>
          <h2>
            {
              ['Tell us about your startup', 'What are you building?', 'Who can see your startup?'][
                step
              ]
            }
          </h2>
          {!id && !!version && step === 0 && (
            <div className="row between">
              <small>Continuing your private draft</small>
              <button type="button" onClick={discard} className="smallLink">
                <Trash2 />
                Discard draft
              </button>
            </div>
          )}
          {step === 0 ? (
            <>
              <LogoUpload file={logo} existing={existing} choose={choose} />
              <label>
                Startup name
                <input {...bind('name', 90)} placeholder="A working name is fine" />
              </label>
              <div className="grid2">
                <label>
                  Industry
                  <select {...bind('category')}>
                    <option value="">Select an industry</option>
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  City or district
                  <input {...bind('city', 80)} placeholder="City or district" />
                </label>
              </div>
              <label>
                Current stage
                <select {...bind('stage')}>
                  {stages.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              {id && v.stage !== data.stage && (
                <label>
                  Reason for stage change
                  <input {...bind('reason', 300)} required={false} />
                </label>
              )}
              <div>
                <label>
                  Startup summary
                  <textarea
                    {...bind('summary', 900)}
                    rows="3"
                    placeholder="What does your startup do, and who is it for?"
                  />
                </label>
                <small>
                  Public and private listings show this summary. Leave out confidential details.
                </small>
              </div>
            </>
          ) : step === 1 ? (
            <>
              <div>
                <label>
                  Customer problem (optional)
                  <textarea
                    {...bind('problem', 1200)}
                    required={false}
                    rows={3}
                    placeholder="What is difficult or costly for your customers today?"
                  />
                </label>
                <small>The problem and solution follow the same access settings.</small>
              </div>
              <label>
                How the solution works
                <textarea
                  {...bind('solution', 2400)}
                  rows="4"
                  placeholder="How do you plan to solve the problem?"
                />
              </label>
              <fieldset>
                <legend>Who would you like to reach?</legend>
                <div className="row">
                  {['general', 'mentor', 'investor'].map((k, i) => (
                    <label className="checkOption" key={k}>
                      <input
                        type="checkbox"
                        checked={v.audience.includes(k)}
                        onChange={(e) =>
                          update({
                            audience: e.target.checked
                              ? [...v.audience, k]
                              : v.audience.filter((a) => a !== k),
                            ...(k === 'investor' && !e.target.checked ? { funding: false } : {}),
                          })
                        }
                      />
                      {['Team members', 'Mentors', 'Investors'][i]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="checkOption">
                <input
                  type="checkbox"
                  checked={v.funding}
                  disabled={!trusted(me) && !v.funding}
                  onChange={(e) =>
                    update({
                      funding: e.target.checked,
                      ...(e.target.checked
                        ? { audience: [...new Set([...v.audience, 'investor'])] }
                        : { goal: 0 }),
                    })
                  }
                />
                Open for investment
              </label>
              {v.funding ? (
                <label>
                  Funding target in NPR
                  <input {...bind('goal')} type="number" min="1" max="1000000000000" />
                </label>
              ) : (
                <small>
                  Investors can discover public and private listings when a verified founder opens
                  fundraising.
                </small>
              )}
              <small>
                You can post paid or equity roles after you publish a listing for team members.
              </small>
            </>
          ) : (
            <>
              {[
                [
                  'public',
                  'Public',
                  'People in the selected audiences can see your summary, customer problem and solution.',
                ],
                [
                  'private',
                  'Private',
                  'Show a summary and logo. Require access to the problem and solution.',
                ],
                [
                  'invite',
                  'Invite only',
                  'Hidden from discovery. Only your team and invited contacts have access.',
                ],
              ].map(([value, name, info]) => (
                <label className="checkOption" key={value}>
                  <input
                    type="radio"
                    name="visibility"
                    checked={v.visibility === value}
                    disabled={value === 'invite' && v.funding}
                    onChange={() =>
                      update({ visibility: value, showcase: value === 'public' && v.showcase })
                    }
                  />
                  <span>
                    {name}
                    <small>{info}</small>
                  </span>
                </label>
              ))}
              {v.visibility === 'public' && (
                <label className="row">
                  <input
                    type="checkbox"
                    checked={v.showcase}
                    onChange={(e) => update({ showcase: e.target.checked })}
                  />
                  Also show the summary and logo on the public homepage
                </label>
              )}
              {v.funding && <small>Turn off fundraising in Goals to use Invite only.</small>}
              <div className="wizardReview">
                <strong>{v.name}</strong>
                <p>{v.summary}</p>
                <small>
                  {v.category} · {v.stage} · {v.city}
                </small>
              </div>
              <small>
                <Lock /> Your workspace stays private. Creating a page won’t publish a feed post.
              </small>
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="row between wizardActions">
            {step ? (
              <button type="button" className="smallLink" onClick={() => move(step - 1)}>
                Back
              </button>
            ) : (
              <Link to={id ? '/startup/' + id : '/mine'} className="smallLink">
                Cancel
              </Link>
            )}
            <button className="primary" value="next" type="submit" disabled={busy}>
              {step < 2 ? 'Continue' : id ? 'Save changes' : 'Create startup'}
            </button>
          </div>
          {!id && (
            <button
              type="submit"
              id="saveDraft"
              hidden
              style={{ display: 'none' }}
              formNoValidate
              disabled={busy}
              value="draft"
            >
              Save draft
            </button>
          )}
        </form>
      </div>
    </div>
  )
}
