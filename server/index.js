import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import swagger from 'swagger-ui-express'
import { ZodError } from 'zod'
import { db, pool, env, prod } from './db.js'
import { endpoints, spec, need } from './core.js'
import { authRoutes } from './auth.js'
import { networkRoutes } from './network.js'
import { companyRoutes } from './companies.js'
import { startupRoutes } from './startups.js'
import { teamRoutes } from './teams.js'
import { workspaceRoutes } from './workspace.js'
import { adminRoutes } from './admin.js'
import { verificationRoutes, expireReviews } from './verification.js'
import { inboxRoutes } from './inbox.js'
export const app = express()
app.disable('x-powered-by')
if (env.TRUST_PROXY === '1') app.set('trust proxy', 1)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'blob:', 'data:'],
        'upgrade-insecure-requests': prod ? [] : null,
      },
    },
    strictTransportSecurity: prod ? undefined : false,
  })
)
app.use((req, res, next) => {
  req.id = randomUUID()
  res.set('X-Request-Id', req.id)
  next()
})
app.get('/health', (_, res) => res.json({ ok: true }))
app.get('/ready', async (_, res) => {
  await db.one('select 1 from profiles limit 1')
  res.json({ ok: true })
})
const api = express.Router()
app.use('/api/v1', api)
api.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  if (!['GET', 'HEAD'].includes(req.method))
    need(
      req.get('origin') === env.APP_ORIGIN && req.get('x-nexus') === '1',
      403,
      'Request origin rejected.'
    )
  next()
})
api.use(rateLimit({ windowMs: 60000, limit: 360, skip: () => env.NODE_ENV === 'test' }))
api.use(
  '/auth',
  rateLimit({
    windowMs: 60000,
    limit: 24,
    skip: (req) => env.NODE_ENV === 'test' || req.path === '/refresh',
  })
)
api.use(cookieParser(), express.json({ limit: '128kb' }))
// Bound chargeable code requests per client, including requests for new contacts.
api.use(
  ['/auth/register', '/auth/send-verify', '/auth/send-reset', '/me/recover-profile'],
  rateLimit({
    windowMs: 3600000,
    limit: 12,
    skip: (req) =>
      env.NODE_ENV === 'test' ||
      !req.body?.phone ||
      (Boolean(req.body?.code) && req.originalUrl.split('?')[0].endsWith('/me/recover-profile')),
    message: { error: { message: 'Too many code requests. Please try again later.' } },
  })
)
const route = endpoints(api)
for (const mount of [
  authRoutes,
  verificationRoutes,
  inboxRoutes,
  networkRoutes,
  startupRoutes,
  companyRoutes,
  teamRoutes,
  workspaceRoutes,
  adminRoutes,
])
  mount(route)
api.get('/openapi.json', (req, res) => res.json(spec))
if (!prod) app.use('/docs', swagger.serve, swagger.setup(spec))
app.use('/api', (req, res) =>
  res.status(404).json({ error: { message: 'No such endpoint', requestId: req.id } })
)
if (existsSync('client/dist/index.html')) {
  app.use(express.static('client/dist', { index: false }))
  app.get('/{*path}', (_, res) => res.sendFile(path.resolve('client/dist/index.html')))
}
app.use((err, req, res, next) => {
  const bad = err instanceof ZodError
  const status =
    bad || err.type === 'entity.parse.failed'
      ? 400
      : err.expected
        ? err.status
        : err.code === '23505'
          ? 409
          : err.code === '23503'
            ? 409
            : err.code === 'LIMIT_FILE_SIZE' || err.type === 'entity.too.large'
              ? 413
              : err.name === 'MulterError'
                ? 400
                : 500
  if (status === 500)
    console.error(
      'Internal error',
      req.id,
      err.code || err.name,
      prod ? '' : err.stack?.split('\n').slice(0, 4).join('\n')
    )
  const message = err.expected
    ? err.message
    : bad
      ? err.issues.map((x) => [x.path.join('.'), x.message].join(' ')).join('. ')
      : {
          400: 'Invalid data',
          409: 'This already exists or its state has changed.',
          413: 'File or request too large.',
        }[status] || 'Unexpected error. Please try again.'
  res.status(status).json({ error: { code: status, message, requestId: req.id } })
})
if (import.meta.main) {
  const expire = () => expireReviews().catch(() => console.error('Identity retention check failed'))
  await expire()
  setInterval(expire, 3600000).unref()
  const server = app.listen(+env.PORT || 4100, env.HOST || '127.0.0.1', () =>
    console.log('NexusGhar API listening on port', env.PORT || 4100)
  )
  let stopping = false
  function shutdown() {
    if (stopping) return
    stopping = true
    server.close(() => pool.end())
  }
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, shutdown)
}
