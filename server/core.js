import { z } from 'zod'
import { randomBytes, createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { env, prod, tx } from './db.js'
if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || !/^[\da-f]{64}$/i.test(env.FILE_KEY || ''))
  throw Error('Missing keys. Run npm run setup.')
if (prod && (!env.APP_ORIGIN?.startsWith('https://') || !env.SMTP_URL || !env.MAIL_FROM))
  throw Error('Production requires HTTPS APP_ORIGIN and SMTP.')
export const id = z.coerce.number().int().positive().max(2147483647)
export const text = (len = 300) => z.string().trim().min(1).max(len),
  opt = (len = 300) => z.string().trim().max(len).default('')
export const web = z
  .string()
  .max(500)
  .url()
  .regex(/^https:\/\/[^/\s@]+(?:\/.*)?$/i)
  .or(z.literal(''))
  .default('')
export const choices = z.enum(['general', 'mentor', 'investor']),
  date = z.iso.date()
export const secret = () => randomBytes(32).toString('hex')
export const digest = (s) => createHash('sha256').update(s).digest('hex')
export function need(ok, status = 403, message = 'You do not have permission to do this.') {
  if (!ok) throw Object.assign(Error(message), { status, expected: true })
}
export function found(row) {
  need(row, 404, 'This item is unavailable.')
  return row
}
export const approved = (p) =>
  p.status === 'approved' && (!p.expires_at || +p.expires_at > Date.now())
export const notify = (q, uid, body, path) =>
  q.one('insert into notifications(recipient_id,body,path) values($1,$2,$3)', [uid, body, path])
export const audit = (q, uid, action, item) =>
  q.one('insert into audit(actor,action,subject) values($1,$2,$3)', [uid, action, String(item)])
export const serialize = (q, uid) => q.one('select pg_advisory_xact_lock(903,$1)', [uid])
export async function current(q, req) {
  let j
  try {
    j = jwt.verify((req.headers.authorization || '').replace(/^Bearer /, ''), env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'nexusghar',
    })
  } catch {
    need(false, 401, 'Please sign in again.')
  }
  const me = await q.one(
    `select p.*,a.email,a.phone,a.plan,s.id sid,s.generation from sessions s join profiles p on p.id=s.profile_id join accounts a on a.id=p.account_id
 where s.id=$1 and s.generation=$2 and s.profile_id=$3 and s.revoked_at is null and s.expires_at>now() and not a.suspended and a.verified_at is not null for share of s`,
    [j.sid, j.g, j.sub]
  )
  need(me, 401, 'Session changed. Sign in again.')
  return me
}
export const spec = {
  openapi: '3.1.0',
  info: { title: 'NexusGhar API', version: '0.5.0' },
  servers: [{ url: '/api/v1' }],
  paths: {},
  components: {
    securitySchemes: { access: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
  },
}
export function endpoints(api) {
  return function route(method, path, scope, fields, handler, extra = []) {
    const body = fields ? z.strictObject(fields) : null
    const key = path.replace(/:(\w+)/g, '{$1}')
    const desc = {
      tags: [path.split('/')[1]],
      summary: `${method.toUpperCase()} ${key} · ${scope}`,
      security: scope === 'public' ? [] : [{ access: [] }],
      parameters: [...path.matchAll(/:(\w+)/g)].map(([, name]) => ({
        name,
        in: 'path',
        required: true,
        schema: { type: 'integer' },
      })),
      responses: {
        200: { description: 'Result in data or a file' },
        400: { description: 'Invalid input' },
        401: { description: 'Sign in required' },
        403: { description: 'Action forbidden' },
        404: { description: 'Not available' },
        409: { description: 'Conflict' },
      },
    }
    if (body)
      desc.requestBody = {
        required: true,
        content: {
          [extra.length ? 'multipart/form-data' : 'application/json']: {
            schema: z.toJSONSchema(body, { io: 'input', unrepresentable: 'any' }),
          },
        },
      }
    if (extra.length) {
      const schema = desc.requestBody.content['multipart/form-data'].schema
      const binary = { type: 'string', format: 'binary' }
      if (path === '/me/verification') {
        const ids = ['citizenship', 'passport', 'license']
        for (const key of ['portrait', ...ids]) schema.properties[key] = binary
        schema.required = ['portrait']
        schema.anyOf = ids.map((key) => ({ required: [key] }))
      } else if (
        ['/my-draft', '/startups', '/startups/:id', '/companies', '/companies/:id'].includes(path)
      ) {
        const formats = desc.requestBody.content
        formats['application/json'] = { schema }
        formats['multipart/form-data'] = {
          schema: {
            type: 'object',
            required: ['values', 'logo'],
            properties: {
              values: { type: 'string', description: 'JSON matching the application/json schema' },
              logo: binary,
            },
          },
        }
      } else schema.properties.file = binary
    } else if (body) {
      const schema = desc.requestBody.content['application/json'].schema
      if (schema.properties?.email && schema.properties?.phone)
        schema.oneOf = [{ required: ['email'] }, { required: ['phone'] }]
    }
    ;(spec.paths[key] ??= {})[method] = desc
    api[method](path, ...extra, async (req, res) => {
      const params = Object.fromEntries(
        Object.entries(req.params).map(([k, v]) => [k, id.parse(v)])
      )
      const b = body ? body.parse(req.body || {}) : {}
      const data = await tx(async (q) => {
        const me = scope === 'public' ? null : await current(q, req)
        if (!['public', 'account'].includes(scope)) {
          need(scope === 'admin' ? me.role === 'admin' : me.role !== 'admin')
          if (scope !== 'admin')
            need(
              me.role === 'general' || approved(me),
              403,
              'Approval required. Open your profile to request a review.'
            )
          if (!['member', 'admin'].includes(scope)) need(me.role === scope)
        }
        return handler({ ...q, me, uid: me?.id, b, req, res, ...params })
      })
      if (data?.fail)
        return res.status(data.fail).json({ error: { message: data.message, requestId: req.id } })
      if (data?.binary) {
        res.type(data.type)
        return res.send(data.binary)
      }
      res.json({ data: data ?? { ok: true } })
    })
  }
}
