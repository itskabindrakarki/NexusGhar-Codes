import { z } from 'zod'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import nodemailer from 'nodemailer'
import { env, prod } from './db.js'
import { need, choices, text, id, digest, secret, audit } from './core.js'
import { contactFields, contact, codeNotice, sendPin, pin, usePin, invalidPin } from './contact.js'
const useSMTP = Boolean(env.SMTP_URL) && env.NODE_ENV !== 'test'
// The transport is public information. Never expose a token, outbox file ID,
// or whether the supplied address already exists through these responses.
function deliveryNotice(purpose) {
  const reset = purpose === 'reset'
  return {
    delivery: useSMTP ? 'smtp' : 'local',
    message: useSMTP
      ? reset
        ? 'If your email is registered, check your inbox for a password reset link.'
        : 'Check your email for a verification link. If you already have an account, sign in or reset your password.'
      : reset
        ? 'Password reset links are saved on this computer.'
        : 'Verification links are saved on this computer.',
  }
}
const password = z
  .string()
  .min(12)
  .max(72)
  .refine((s) => Buffer.byteLength(s) <= 72, 'Maximum 72 UTF-8 bytes.')
const token = z.string().length(64)
const cookie = { httpOnly: true, sameSite: 'strict', secure: prod, path: '/api/v1/auth' }
const ttl = 14 * 86400 * 1000
export const hashPassword = (s) => bcrypt.hash(s, env.NODE_ENV === 'test' ? 4 : 12)
const dummy = bcrypt.hashSync('invalid-account-login', env.NODE_ENV === 'test' ? 4 : 12)
async function emailCode(q, user, purpose) {
  const code = secret()
  await q.rows('delete from email_tokens where account_id=$1 and purpose=$2', [user.id, purpose])
  await q.rows("insert into email_tokens values($1,$2,$3,now()+interval '30 minutes')", [
    digest(code),
    user.id,
    purpose,
  ])
  const primary = await q.one('select role from profiles where account_id=$1 order by id limit 1', [
    user.id,
  ])
  const url = env.APP_ORIGIN + '/' + purpose + '/' + primary.role + '#' + code
  const mail = {
    from: env.MAIL_FROM,
    to: user.email,
    subject: purpose === 'verify' ? 'Verify your NexusGhar email' : 'Reset your NexusGhar password',
    text: `Open this link within 30 minutes.\n${url}\nIf you did not request it, ignore this email.`,
  }
  if (useSMTP) {
    need(env.MAIL_FROM, 503, 'Email delivery needs a sender address. Contact the site owner.')
    try {
      const transport = nodemailer.createTransport(env.SMTP_URL)
      const result = await transport.sendMail(mail)
      if (result.rejected?.length) throw Error('Message rejected')
    } catch {
      need(false, 503, 'The email service is unavailable. Please try again later.')
    }
  } else if (!prod) {
    const dir = env.LOCAL_OUTBOX || (env.NODE_ENV === 'test' ? '.local/test-mail' : '.local/mail')
    await mkdir(dir, { recursive: true, mode: 0o700 })
    await writeFile(dir + '/' + user.id + '-' + purpose + '.txt', mail.to + '\n' + mail.text, {
      mode: 0o600,
    })
  }
}
function issue(q, s, key) {
  q.res.cookie('nx_refresh', key, { ...cookie, maxAge: ttl })
  return {
    token: jwt.sign({ sid: s.id, sub: String(s.profile_id), g: s.generation }, env.JWT_SECRET, {
      issuer: 'nexusghar',
      expiresIn: '15m',
      algorithm: 'HS256',
    }),
    profile: s.profile_id,
  }
}
async function rotate(q, s, profile, change) {
  const key = secret()
  await q.rows('insert into spent_tokens values($1,$2)', [s.refresh_hash, s.id])
  const next = await q.one(
    'update sessions set profile_id=$2,generation=generation+$3,refresh_hash=$4 where id=$1 returning *',
    [s.id, profile, change ? 1 : 0, digest(key)]
  )
  return issue(q, next, key)
}
export function authRoutes(r) {
  r(
    'post',
    '/auth/register',
    'public',
    { ...contactFields, password, role: choices, name: text(90) },
    async (q) => {
      const { b } = q
      const dest = contact(b)
      const a = await q.one(
        'insert into accounts(email,password_hash,phone) values($1,$2,$3) on conflict do nothing returning *',
        [b.email, await hashPassword(b.password), b.phone]
      )
      if (a) {
        await q.rows('insert into profiles(account_id,role,name) values($1,$2,$3)', [
          a.id,
          b.role,
          b.name,
        ])
        if (b.phone) await sendPin(q, a.id, 'verify', dest)
        else await emailCode(q, a, 'verify')
      }
      return b.phone ? codeNotice(dest) : deliveryNotice('verify')
    }
  )
  for (const purpose of ['verify', 'reset']) {
    r('post', '/auth/send-' + purpose, 'public', contactFields, async (q) => {
      const dest = contact(q.b)
      const a = await q.one(
        'select * from accounts where (email=$1 or phone=$2) and not suspended for update',
        [q.b.email, q.b.phone]
      )
      if (a && (purpose === 'reset' || !a.verified_at)) {
        if (q.b.phone) await sendPin(q, a.id, purpose, dest)
        else await emailCode(q, a, purpose)
      }
      return q.b.phone ? codeNotice(dest) : deliveryNotice(purpose)
    })
    r(
      'post',
      '/auth/phone-' + purpose,
      'public',
      {
        phone: contactFields.phone.unwrap(),
        code: pin,
        ...(purpose === 'reset' ? { password } : {}),
      },
      async (q) => {
        const a = await q.one(
          'select id from accounts where phone=$1 and not suspended for update',
          [q.b.phone]
        )
        if (!a || !(await usePin(q, a.id, purpose, q.b.phone, q.b.code))) return invalidPin
        if (purpose === 'verify')
          await q.rows('update accounts set verified_at=now() where id=$1', [a.id])
        else {
          await q.rows('update accounts set password_hash=$1 where id=$2', [
            await hashPassword(q.b.password),
            a.id,
          ])
          await q.rows(
            'update sessions set revoked_at=now() where profile_id in(select id from profiles where account_id=$1)',
            [a.id]
          )
        }
      }
    )
    r(
      'post',
      '/auth/' + purpose,
      'public',
      { token, ...(purpose === 'reset' ? { password } : {}) },
      async (q) => {
        const row = await q.one(
          'delete from email_tokens where digest=$1 and purpose=$2 and expires_at>now() returning account_id',
          [digest(q.b.token), purpose]
        )
        need(row, 400, 'Link expired or already used. Request another email.')
        if (purpose === 'verify')
          await q.rows('update accounts set verified_at=now() where id=$1', [row.account_id])
        else {
          await q.rows('update accounts set password_hash=$1 where id=$2', [
            await hashPassword(q.b.password),
            row.account_id,
          ])
          await q.rows(
            'update sessions set revoked_at=now() where profile_id in(select id from profiles where account_id=$1)',
            [row.account_id]
          )
        }
      }
    )
  }
  r(
    'post',
    '/auth/login',
    'public',
    {
      ...contactFields,
      password: z.string().min(1).max(80),
      role: z.enum(['general', 'mentor', 'investor', 'admin']).optional(),
    },
    async (q) => {
      contact(q.b)
      const a = await q.one(
        `select a.*,p.id pid from accounts a join profiles p on a.id=p.account_id
        where (a.email=$1 or a.phone=$2) and (case when $3::text is null then p.role<>'admin' else p.role=$3 end)`,
        [q.b.email, q.b.phone, q.b.role]
      )
      const ok = await bcrypt.compare(q.b.password, a?.password_hash || dummy)
      need(
        ok && a && !a.suspended && Buffer.byteLength(q.b.password) <= 72,
        401,
        'Check your sign-in details and try again.'
      )
      need(
        a.verified_at,
        403,
        q.b.phone
          ? 'Verify your mobile number before signing in.'
          : 'Verify your email before signing in.'
      )
      if (q.req.cookies.nx_refresh)
        await q.rows('update sessions set revoked_at=now() where refresh_hash=$1', [
          digest(q.req.cookies.nx_refresh),
        ])
      const key = secret()
      const s = await q.one(
        'insert into sessions(id,profile_id,refresh_hash,expires_at) values($1,$2,$3,$4) returning *',
        [randomUUID(), a.pid, digest(key), new Date(Date.now() + ttl)]
      )
      return issue(q, s, key)
    }
  )
  r('post', '/auth/refresh', 'public', null, async (q) => {
    const key = digest(q.req.cookies.nx_refresh || '')
    const s = await q.one(
      `select s.* from sessions s join profiles p on p.id=s.profile_id join accounts a on a.id=p.account_id where s.refresh_hash=$1 and s.revoked_at is null and s.expires_at>now() and not a.suspended for update of s`,
      [key]
    )
    if (!s) {
      await q.rows(
        'update sessions set revoked_at=now() where id=(select session_id from spent_tokens where token_hash=$1)',
        [key]
      )
      q.res.clearCookie('nx_refresh', cookie)
      return { fail: 401, message: 'Please sign in.' }
    }
    return rotate(q, s, s.profile_id, false)
  })
  r('post', '/auth/logout', 'public', null, async (q) => {
    await q.rows('update sessions set revoked_at=now() where refresh_hash=$1', [
      digest(q.req.cookies.nx_refresh || ''),
    ])
    q.res.clearCookie('nx_refresh', cookie)
  })
  r('post', '/auth/logout-all', 'account', null, async (q) => {
    await q.rows(
      'update sessions set revoked_at=now() where profile_id in(select id from profiles where account_id=$1)',
      [q.me.account_id]
    )
    q.res.clearCookie('nx_refresh', cookie)
  })
  // Only the original owner can release a pre-upgrade profile to a fresh login.
  r(
    'post',
    '/me/recover-profile',
    'account',
    { profile: id, ...contactFields, code: pin.optional(), password: password.optional() },
    async (q) => {
      const dest = contact(q.b)
      const held = await q.one(
        `select a.id from accounts a join profiles p on p.account_id=a.id
      where p.id=$1 and a.legacy_owner=$2 and a.suspended and p.role<>'admin' for update of a`,
        [q.b.profile, q.me.account_id]
      )
      need(held && q.me.role !== 'admin', 404, 'This profile is unavailable.')
      const used = await q.one('select 1 from accounts where email=$1 or phone=$2', [
        q.b.email,
        q.b.phone,
      ])
      if (!q.b.code) {
        if (!used) await sendPin(q, held.id, 'split', dest)
        return codeNotice(dest)
      }
      need(q.b.password, 400, 'Choose a password for the recovered account.')
      if (used || !(await usePin(q, held.id, 'split', dest, q.b.code))) return invalidPin
      await q.rows(
        'update accounts set email=$2,phone=$3,password_hash=$4,legacy_owner=null,suspended=false,verified_at=now() where id=$1',
        [held.id, q.b.email, q.b.phone, await hashPassword(q.b.password)]
      )
      await audit(q, q.uid, 'account.recovered', q.b.profile)
    }
  )
  r('get', '/me', 'account', null, async (q) => {
    const { sid, generation, avatar_key, ...profile } = q.me
    profile.has_avatar = !!avatar_key
    const roles = await q.rows(
      'select role,id,status,name from profiles where account_id=$1 order by id',
      [profile.account_id]
    )
    const categories = await q.rows('select name from categories order by name')
    const recoverable = await q.rows(
      'select p.id,p.role,p.name from accounts a join profiles p on p.account_id=a.id where a.legacy_owner=$1 and a.suspended',
      [profile.account_id]
    )
    return { profile, roles, recoverable, categories: categories.map((c) => c.name) }
  })
}
