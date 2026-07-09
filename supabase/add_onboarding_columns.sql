-- Run once against the team Supabase project (SQL editor or `supabase db push`).
-- Adds the onboarding fields collected in design_finish/02-onboarding-1.html,
-- 03-onboarding-2.html and 04-onboarding-3.html that user_profiles is currently
-- missing. Until these columns exist, backend/repository/user_repository.py
-- drops only the specific missing column(s) per save/read and keeps every
-- other field working — but gp_name, gp_email, smoker, weight, etc. won't
-- actually persist until this migration runs.

alter table user_profiles
  add column if not exists smoker boolean not null default false,
  add column if not exists weight numeric,
  add column if not exists height_cm numeric,
  add column if not exists family_history boolean not null default false,
  add column if not exists gp_name text not null default '',
  add column if not exists gp_email text not null default '',
  add column if not exists emergency_contact text not null default '';

-- Red-flag episode tracking (backend/services/red_flags.py). Lets the server
-- remember the last rule it showed the calm "book your GP" prompt for, and
-- when, so the same episode never repeats itself, per CLAUDE.md ("appears
-- once per episode").
alter table user_profiles
  add column if not exists red_flag_last_rule text,
  add column if not exists red_flag_last_shown_at timestamptz;

-- Adds bristol_type, stool_colour and input_mode to symptom_logs, per the
-- CLAUDE.md data model (symptom_logs: ... bristol_type nullable, input_mode
-- tap/snap/say ...). stool_colour backs the "dark or black stool" red-flag
-- rule. Collected by the tap grid's Stool step (design_finish/09-log-grid.html)
-- but previously had nowhere to persist. Until this runs,
-- backend/repository/symptom_repository.py falls back to inserting without
-- these columns.
alter table symptom_logs
  add column if not exists bristol_type smallint,
  add column if not exists stool_colour text,
  add column if not exists input_mode text not null default 'tap';

-- Reports table, per the CLAUDE.md data model (reports: period, language,
-- pdf_path). Persists every GP report generated, so returning users aren't
-- asked to regenerate one, and the "Together" community stats can show a
-- real % of the cohort who went on to generate a report instead of a static
-- placeholder. Until this table exists, backend/repository/report_repository.py
-- no-ops report saves and treats the community report-rate stat as 0.
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  period_start date not null,
  period_end date not null,
  language text not null default 'en',
  narrative text,
  questions jsonb,
  pdf_path text,
  gp_shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists reports_user_id_idx on reports (user_id);
