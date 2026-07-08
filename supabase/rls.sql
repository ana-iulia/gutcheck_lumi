-- Run once against the team Supabase project after `npm run db:push`.
-- Defense in depth: the app's data path is api/ functions only, and every
-- query there filters by user id. Enabling RLS with no policies means the
-- anon and authenticated PostgREST roles can read and write nothing, so a
-- leaked anon key cannot touch gut data directly.

alter table profiles enable row level security;
alter table symptom_logs enable row level security;
alter table food_logs enable row level security;
alter table reports enable row level security;
alter table streaks enable row level security;
