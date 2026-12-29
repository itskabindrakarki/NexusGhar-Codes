import { randomInt, createHmac } from 'node:crypto'
import { writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import nodemailer from 'nodemailer'
import { z } from 'zod'
import { env, prod } from './db.js'
import { need } from './core.js'
const email = z.string().trim().toLowerCase().pipe(z.email().max(254))
const phone = z
  .string()
  .trim()
  .max(32)
  .transform((v) => {
    const x = v.replace(/[\s()-]/g, '')
    if (/^9\d{9}$/.test(x)) return '+977' + x
    if (/^9779\d{9}$/.test(x)) return '+' + x
    return x
  })
  .pipe(
    z
      .string()
      .regex(
        /^\+[1-9]\d{7,14}$/,
        'Use a 10-digit Nepal mobile number or include + and the country code.'
      )
  )
export const contactFields = { email: email.optional(), phone: phone.optional() }
export const pin = z.string().regex(/^\d{6}$/, 'Enter the six-digit code.')
export function contact(b) {
  need(Boolean(b.phone) !== Boolean(b.email), 400, 'Provide one email address or mobile number.')
  return b.phone || b.email
}
function channel(dest) {
  const sms = !dest.includes('@')
  if (env.NODE_ENV === 'test') return 'local'
  if (sms && env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM) return 'sms'
  if (!sms && env.SMTP_URL && env.MAIL_FROM) return 'smtp'
  need(!prod, 503, 'Delivery is unavailable. Contact the site operator.')
  return 'local'
}
export function codeNotice(dest) {
  const delivery = channel(dest)
  return {
    delivery,
    message:
      delivery === 'local'
        ? 'A code for eligible accounts is saved on this computer.'
        : 'Check your messages for a six-digit code. If you already have an account, sign in or reset your password.',
  }
}
const signature = (id, purpose, destination, code) =>
  createHmac('sha256', env.JWT_SECRET)
    .update(JSON.stringify([id, purpose, destination, code]))
    .digest('hex')
export async function sendPin(q, id, purpose, dest) {
  const method = channel(dest)
  const code = String(randomInt(100000, 1000000))
  const key = signature(id, purpose, dest, code)
  await q.rows('delete from contact_codes where expires_at<=now()')
  const row = await q.one(
    `insert into contact_codes(account_id,purpose,destination,digest) values($1,$2,$3,$4)
 on conflict(account_id,purpose) do update set destination=$3,digest=$4,attempts=0,sent_at=now(),expires_at=now()+interval '10 minutes'
 where contact_codes.sent_at<=now()-interval '60 seconds' returning account_id`,
    [id, purpose, dest, key]
  )
  if (!row) return
  const title = {
    reset: 'password reset',
    verify: 'phone verification',
    split: 'separate account',
  }[purpose]
  const body = `NexusGhar ${title} code: ${code}. Expires in 10 minutes. Do not share this code.`
  if (method === 'local') {
    const dir = env.LOCAL_OUTBOX || (env.NODE_ENV === 'test' ? '.local/test-mail' : '.local/mail')
    await mkdir(dir, { recursive: true, mode: 0o700 })
    await writeFile(join(dir, id + '-' + purpose + '-code.txt'), dest + '\n' + body, {
      mode: 0o600,
    })
    return
  }
  try {
    if (method === 'sms') {
      const sid = env.TWILIO_ACCOUNT_SID
      const res = await fetch(
        'https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json',
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
          headers: {
            Authorization:
              'Basic ' + Buffer.from(sid + ':' + env.TWILIO_AUTH_TOKEN).toString('base64'),
          },
          body: new URLSearchParams({ From: env.TWILIO_FROM, To: dest, Body: body }),
        }
      )
      if (!res.ok) throw Error()
    } else {
      const result = await nodemailer
        .createTransport(env.SMTP_URL)
        .sendMail({
          to: dest,
          from: env.MAIL_FROM,
          subject: 'NexusGhar account confirmation',
          text: body,
        })
      if (result.rejected?.length) throw Error()
    }
  } catch {
    need(false, 503, 'Code delivery failed. Please try again later.')
  }
}
export const invalidPin = {
  fail: 400,
  message: 'Invalid or expired code. Request a new code after one minute.',
}
export async function usePin(q, id, purpose, dest, code) {
  const row = await q.one(
    `update contact_codes set attempts=attempts+1 where account_id=$1 and purpose=$2
 and expires_at>now() and attempts<5 returning digest`,
    [id, purpose]
  )
  if (!row || row.digest !== signature(id, purpose, dest, code)) return false
  await q.rows('delete from contact_codes where account_id=$1 and purpose=$2', [id, purpose])
  return true
}
