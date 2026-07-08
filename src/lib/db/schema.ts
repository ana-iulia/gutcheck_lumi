import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { SYMPTOM_TYPES } from '../symptoms'

// Every table carries user_id (the Supabase Auth user id). It is never optional.
// Every query in api/ filters by it. No exceptions.

export const symptomTypeEnum = pgEnum('symptom_type', SYMPTOM_TYPES)

export const severityEnum = pgEnum('severity', ['mild', 'moderate', 'severe'])

export const inputModeEnum = pgEnum('input_mode', ['tap', 'snap', 'say'])

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().unique(),
  age: integer('age').notNull(),
  sex: text('sex').notNull(),
  demographic: text('demographic').notNull(),
  smoker: boolean('smoker').notNull(),
  weight: real('weight').notNull(),
  language: text('language').notNull().default('en'),
  familyHistory: text('family_history'),
  nhsGp: text('nhs_gp'),
  emergencyContact: text('emergency_contact'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const symptomLogs = pgTable(
  'symptom_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull(),
    symptomType: symptomTypeEnum('symptom_type').notNull(),
    severity: severityEnum('severity'),
    bristolType: integer('bristol_type'),
    inputMode: inputModeEnum('input_mode').notNull(),
    // Free text for the Other option and for detail from the Say flow.
    note: text('note'),
    loggedAt: timestamp('logged_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('symptom_logs_user_logged_idx').on(table.userId, table.loggedAt)],
)

export const foodLogs = pgTable(
  'food_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull(),
    foodLabel: text('food_label').notNull(),
    nutritionContext: jsonb('nutrition_context'),
    loggedAt: timestamp('logged_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('food_logs_user_logged_idx').on(table.userId, table.loggedAt)],
)

export const reports = pgTable('reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  // The spec says daterange. Drizzle has no native daterange type, so the
  // period is two date columns. Same information, simpler tooling.
  periodStart: date('period_start').notNull(),
  periodEnd: date('period_end').notNull(),
  language: text('language').notNull().default('en'),
  pdfPath: text('pdf_path'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const streaks = pgTable('streaks', {
  userId: text('user_id').primaryKey(),
  currentWeekDays: integer('current_week_days').notNull().default(0),
  lifetimeDays: integer('lifetime_days').notNull().default(0),
  lastLoggedAt: timestamp('last_logged_at', { withTimezone: true }),
})
