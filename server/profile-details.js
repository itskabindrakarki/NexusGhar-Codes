import { z } from 'zod'
import { opt, web } from './core.js'
import { stages } from './startups.js'

// Only these opt-in fields can leave the account as part of the member profile.
const shared = {
  organization: opt(100),
  experience: z.number().int().min(0).max(85).nullable().default(null),
  languages: z.array(z.string().trim().min(1).max(45)).max(12).default([]),
  website: web,
  linkedin: web.refine((s) => {
    if (!s) return true
    if (!URL.canParse(s)) return false
    const hostname = new URL(s).hostname
    return hostname === 'linkedin.com' || hostname.endsWith('.linkedin.com')
  }, 'Enter a LinkedIn URL starting with https://'),
}
const choice = (...values) => z.enum(['', ...values]).default('')
const multi = (options) =>
  z
    .array(z.enum(options))
    .max(options.length)
    .refine((a) => new Set(a).size === a.length, 'Choose each option once.')
    .default([])
const ticket = z.number().int().positive().max(1e12).nullable().default(null)
export const profileDetails = z
  .discriminatedUnion('role', [
    z.strictObject({
      ...shared,
      role: z.literal('general'),
      education: opt(150),
      workMode: choice('Remote', 'On-site', 'Hybrid', 'Flexible'),
      lookingFor: multi([
        'Co-founder',
        'Team member',
        'Paid work',
        'Equity roles',
        'Project collaboration',
      ]),
    }),
    z.strictObject({
      ...shared,
      role: z.literal('mentor'),
      stages: multi(stages),
      sessionMode: choice('Online', 'In person', 'Online or in person'),
      duration: choice('15 minutes', '30 minutes', '45 minutes', '60 minutes', 'Flexible'),
    }),
    z.strictObject({
      ...shared,
      role: z.literal('investor'),
      stages: multi(stages),
      investorType: choice(
        'Angel investor',
        'Venture fund',
        'Syndicate',
        'Corporate investor',
        'Family office',
        'Other'
      ),
      ticketMin: ticket,
      ticketMax: ticket,
    }),
  ])
  .refine(
    (d) =>
      d.role !== 'investor' ||
      d.ticketMin === null ||
      d.ticketMax === null ||
      d.ticketMax >= d.ticketMin,
    'The maximum investment must be at least the minimum.'
  )
