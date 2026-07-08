import { and, eq, gte, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { db } from '../../src/lib/db'
import { streaks, symptomLogs } from '../../src/lib/db/schema'
import { checkRedFlags } from '../../src/lib/redFlags'
import { SYMPTOM_TYPES } from '../../src/lib/symptoms'
import { requireUserId } from '../lib/auth'

const bodySchema = z.object({
  symptomType: z.enum(SYMPTOM_TYPES),
  severity: z.enum(['mild', 'moderate', 'severe']).optional(),
  bristolType: z.number().int().min(1).max(7).optional(),
  inputMode: z.enum(['tap', 'snap', 'say']),
  note: z.string().trim().min(1).max(500).optional(),
})

const RED_FLAG_WINDOW_DAYS = 60

export const saveLogRoute = new Hono().post('/save-log', async (c) => {
  const userId = await requireUserId(c.req.header('authorization'))
  if (!userId) return c.json({ error: 'unauthorised' }, 401)

  const body = await c.req.json().catch(() => null)
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: 'invalid_body', details: parsed.error.flatten() }, 400)
  }

  const { symptomType, severity, bristolType, inputMode, note } = parsed.data
  const now = new Date()

  // 1. Save the log. Every write carries the user id.
  const [saved] = await db
    .insert(symptomLogs)
    .values({ userId, symptomType, severity, bristolType, inputMode, note, loggedAt: now })
    .returning({ id: symptomLogs.id, loggedAt: symptomLogs.loggedAt })

  // 2. Red-flag check, server-side on every save. The rules need the
  //    trailing window of this user's logs, nobody else's.
  const windowStart = new Date(now.getTime() - RED_FLAG_WINDOW_DAYS * 86_400_000)
  const recent = await db
    .select({ symptomType: symptomLogs.symptomType, loggedAt: symptomLogs.loggedAt })
    .from(symptomLogs)
    .where(and(eq(symptomLogs.userId, userId), gte(symptomLogs.loggedAt, windowStart)))
  const redFlag = checkRedFlags(recent, now)
  // TODO: once-per-episode suppression. Track the last prompted episode so
  // the same pattern does not re-prompt on every save.

  // 3. Gentle streak. Both counters are derived from distinct log days, so
  //    they can only ever grow and a missed day never zeroes anything.
  const [counts] = await db
    .select({
      lifetimeDays: sql<number>`count(distinct date_trunc('day', ${symptomLogs.loggedAt}))::int`,
      currentWeekDays: sql<number>`count(distinct date_trunc('day', ${symptomLogs.loggedAt})) filter (where ${symptomLogs.loggedAt} >= date_trunc('week', now()))::int`,
    })
    .from(symptomLogs)
    .where(eq(symptomLogs.userId, userId))

  await db
    .insert(streaks)
    .values({
      userId,
      lifetimeDays: counts?.lifetimeDays ?? 1,
      currentWeekDays: counts?.currentWeekDays ?? 1,
      lastLoggedAt: now,
    })
    .onConflictDoUpdate({
      target: streaks.userId,
      set: {
        lifetimeDays: counts?.lifetimeDays ?? 1,
        currentWeekDays: counts?.currentWeekDays ?? 1,
        lastLoggedAt: now,
      },
    })

  return c.json({
    ok: true,
    log: saved,
    redFlag,
    streak: {
      lifetimeDays: counts?.lifetimeDays ?? 1,
      currentWeekDays: counts?.currentWeekDays ?? 1,
    },
  })
})
