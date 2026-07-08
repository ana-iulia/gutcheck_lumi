# CLAUDE.md for GutCheck

Project context for Claude Code. Read this before writing any code.

## What we are building

GutCheck is a private bowel-health symptom tracker built for the ZOE Women in Tech Hackathon (July 8 to 9, 2026, London). It focuses on colon cancer early signals in underrepresented communities. Users log symptoms in under 20 seconds, see personal and community trends, and generate a doctor-ready report that helps them get taken seriously at the GP.

**The product never diagnoses.** It records symptoms, spots patterns, and when a pattern matches known red flags it says one calm thing: book your GP now, with an NHS 111 link. A clinician interprets.

## Hackathon constraints

- Two-day build. Ship the MVP scope below and nothing more.
- The demo runs on a phone browser and on desktop. Everything must degrade gracefully.
- When in doubt, choose simpler, warmer, and fewer screens.

## MVP scope (from team planning session)

### 1. Onboarding
- a) Create account with email and password (Supabase Auth on the team account)
- b) Mandatory profile: age, demographic, sex, smoker or non-smoker, weight
- c) Optional profile: family history, NHS GP practice, emergency contact
- Language dropdown at onboarding. The choice persists to the profile and drives all UI copy.

### 2. Core features
- **a) Symptom log with three input modes:**
  - **Tap** opens the symptom grid: blood, changed bowel habit, pain, bloating, fatigue, weight change, with a Bristol-style visual stool picker. The wider set (nausea, vomiting, appetite loss, mucus) plus an Other option with optional free text sits behind a "More symptoms" reveal, so no symptom is ever unloggable and the primary grid stays calm.
  - **Snap** takes a food photo with ZOE-style nutrition context. Mock the recognition for the hackathon and label it clearly as simulated. Poop logging is grid-based and visual only for MVP. Stool photos are post-MVP.
  - **Say** opens the AI chatbot (Lumi). The user speaks or types in their own language. ElevenLabs is Lumi's ears: multilingual speech to text on the way in. OpenAI via LangChain in backend/ is Lumi's brain: it holds the conversation and extracts structured symptoms, and the GP report always comes out in English whatever language the user spoke. The app always confirms with the user before saving. This is the demo moment: speak in your own language, hand your GP an English report.
- **b) Trends:**
  - Personal: a symptom timeline over days and weeks
  - Together (global): anonymous aggregate comparison, filterable by age band
- **c) GP report:**
  - One tap to share or download as a clean PDF
  - Always generated in English for the clinician, regardless of the app language

### 3. Gamification
- A gentle streak (see the Gamification spec below) plus Lumi mascot reactions
- No guilt mechanics anywhere. Ever.

## Post-MVP (do NOT build these now)
- Stool photo analysis
- Full always-on voice agent
- Additional languages beyond the launch set
- Animated Lumi
- GP-side live viewing link

## Stack

Frontend: React + Vite + TypeScript in ui/. Backend: FastAPI (Python) in backend/ with LangChain and OpenAI as Lumi's brain, plus ElevenLabs for multilingual speech to text. Supabase (Auth and Postgres, on the team account). Deploy: Render via render.yaml, one web service that builds ui/ and serves it from FastAPI.

## Architecture rules (non-negotiable)

1. **The OpenAI and ElevenLabs API keys never touch the client.** All AI and voice calls go through the FastAPI backend. Keys live in Render env vars and gitignored .env files only.
2. **Per-user isolation on every query.** Every route must derive the user id from a verified Supabase Auth token and filter every read and write by it. No query ships without a user filter. Aggregate queries return only anonymised counts, never rows. KNOWN GAP (2026-07-08): the current API trusts a client-supplied user_id and ui/ sends no auth header, so any user can read any user's data. Fix before demo. RLS enable script for defense in depth: supabase/rls.sql.
3. Supabase Auth manages sessions.
4. The red-flag check runs server-side on every symptom save. It is never client-only. KNOWN GAP (2026-07-08): not yet implemented in backend/. The tested reference implementation with 13 tests lives in git history at commit 3c109f7, src/lib/redFlags.ts. Port it.
5. The .env file is gitignored. Never commit keys.

## Data model

Source of truth is the team Supabase project; backend/repository/ is the only access layer. Every table carries user_id. It is never optional.

- profiles: age, sex, demographic, smoker, weight, language, family_history (nullable), nhs_gp (nullable), emergency_contact (nullable)
- symptom_logs: symptom_type (core grid plus nausea, vomiting, appetite_loss, mucus_in_stool, other), severity, bristol_type (nullable), input_mode (tap, snap, or say), note (nullable free text for Other and Say detail), logged_at
- food_logs: food_label, nutrition_context (jsonb), logged_at
- reports: period (daterange), language, pdf_path
- streaks: current_week_days, lifetime_days, last_logged_at (see the Gamification spec)

## UX and UI principles (seamless and friendly)

The user is often embarrassed and may have been dismissed by a doctor before. Every screen either rebuilds trust or loses her. These rules apply to every component:

1. **One primary action per screen.** The user should never wonder what to do next. Each screen has a single clear call to action in the marigold accent colour.
2. **Never dead-end the user.** Every flow ends with a confirmation and an obvious way home. Every error state says what happened and offers one recovery action.
3. **Large touch targets.** Minimum 48px tap areas everywhere. The core audience includes people over 50.
4. **No typing unless the user chooses it.** Every core flow is completable by tapping alone. Text input exists only as an optional path (the Other field, the chat).
5. **Progressive disclosure.** Ask follow-up questions only when an answer needs them. A normal day is one tap and done.
6. **Instant feedback.** Every tap responds within 100ms with a visible state change. Use Framer Motion for gentle transitions, 200 to 300ms, and respect prefers-reduced-motion.
7. **Loading states are calm.** Use soft skeletons, never spinners with alarming copy. Nothing in this app should ever feel urgent except the red-flag prompt.
8. **Consistent visual language.** Aubergine for text, warm sand backgrounds, marigold for primary actions, sage for positive states, soft coral reserved exclusively for the red-flag prompt. Rounded corners (14 to 22px), one shadow style.
9. **Accessibility is not optional.** Visible focus states, aria-pressed on all toggles, colour is never the only signal, text contrast meets WCAG AA.
10. **Privacy is visible.** The quick-hide control and the "no name, no account needed to browse" reassurance appear where users would naturally worry.
11. **One mobile layout everywhere.** GutCheck is a mobile app delivered through the browser. Every screen is designed at mobile width only. On larger screens the whole app renders inside a centred mobile frame (max width 430px). There are no desktop layouts, no responsive breakpoints inside the frame, and no interaction may depend on hover. Every screen in ui/ renders inside the shared mobile frame wrapper, never outside it.

## Interaction patterns (flow decisions, not visual design)

The visual design is coming from the team. Do not invent UI. These flow decisions are locked and apply whatever the screens end up looking like:

1. **The "most people" anchor.** The Bristol picker and every severity choice show where most people sit, for example "Types 3 and 4 are the most common." It answers "is this normal?" at the exact moment the worry appears, which is the same emotional job the Together trends do. Anchors use static, clinically sensible copy for MVP. The aggregate-trends endpoint can feed them live numbers later.
2. **Check-in flow in the shape of Visible's, flow only.** One daily check-in entry point on the home screen. Symptoms are rated none, mild, moderate or severe in a single pass with one primary action. A "use previous answers" quick-fill keeps a repeat day under 20 seconds. The flow always ends with a confirmation and an obvious way home.

## Copywriting rules (apply to every string in the app and every document)

1. **No em dashes.** Use a comma, a full stop, or the word "and" instead.
2. **No fragmented or broken sentences.** Every sentence is complete, with a subject and a verb. Punchy is fine. Broken is not.
3. Warm, plain, dignified. No medical jargon to users and no baby talk either.
4. Never guilt and never alarm. Reassure where clinically honest, for example: "Blood is often caused by something minor, like piles. Logging it makes sure it is never ignored."
5. Short sentences are welcome. Aim for one idea per sentence.
6. Buttons are verbs: "Log today", "See my report", "Show my GP".
7. The kindness test applies to every string: would this sentence feel kind to someone who just logged blood for the third time? If not, rewrite it.

## Gamification spec: the gentle streak

Streaks in a symptom app must never punish. These are the rules:

1. **Count presence, not perfection.** The headline number is "days Lumi has known you". It is a lifetime counter that only ever goes up and can never be lost.
2. **Weekly rhythm, not a daily chain.** The active metric is "logged X of 7 days this week". Five out of seven shows the same warm state as seven out of seven. Missing a day never zeroes anything.
3. **Gaps are absorbed silently.** Returning after a week away shows "Welcome back. Your history is all still here." The app never says "you lost your streak".
4. **Lumi reacts with warmth on both ends.** Frequent logging makes Lumi bright and chirpy. After a long gap Lumi is gently pleased to see you. Lumi is never disappointed.
5. **One true achievement.** A single badge exists in the whole app: "You showed your report to a GP." That is the boss level.

### Awards and trophies

The principle: reward progress along the care pathway, courage, and contribution. Never reward symptom content, severity, perfect consecutive chains, or comparison between users. No leaderboards. Trophies appear quietly after the moment is earned and are never shown as pressure toward the next one.

Evidence trophies (the care pathway):
- First Light: completed the first check-in
- Seven Days Seen: 7 lifetime log days (never consecutive, always lifetime)
- The Fortnight: 14 lifetime log days
- Pattern Keeper: 21 lifetime log days. This mirrors the NICE threshold where persistent symptoms warrant investigation, so the gamification milestone and the clinical milestone are the same number.
- Report Ready: generated the first GP report
- Heard: showed the report to a GP. This is the boss level, the only gold trophy, and the only confetti moment in the app.
- Kit Complete: self-reported returning a FIT test

Courage trophies:
- Three Ways In: used tap, snap, and say at least once each
- The Return: came back after 7 or more days away. Copy: "You came back. That is what matters."

Contribution trophies:
- Counted In: opted into anonymous research sharing. Copy: "Communities like yours just became more visible."
- Five of Five: logged all five plant groups in one week

All trophy names, icons, and unlock copy follow the copywriting rules and the kindness test.

## Notifications spec (retention, Lumi-voiced)

Notifications are the retention engine. Every notification is written in Lumi's voice and obeys the copywriting rules. Use the Capacitor Local Notifications plugin for MVP. Push infrastructure (FCM and APNs) is post-MVP.

Notification types, in priority order:

1. **Daily anchor.** One per day at the routine moment chosen at onboarding, for example "with my morning tea" or "after evening prayers". Never a raw clock time in the copy. Include notification action buttons: "All fine" logs a good day instantly and "Something's off" deep-links into the check-in.
2. **Evidence milestone.** Sent when logging crosses 7, 14, and 21 days. Example: "You have logged 14 days. Your report just got stronger."
3. **Weekly pattern note.** One per week, for example Sunday evening: "Your week in patterns is ready."
4. **Community pull.** At most monthly: "412 women added their signals this month. You are part of something."
5. **Red-flag follow-up.** If the red-flag prompt was shown and the user has not confirmed booking a GP within 3 days, send exactly one gentle nudge: "That pattern we spotted is still worth a call. Your report is ready whenever you are." This notification never repeats within the same episode.

Hard rules:

- Maximum one notification per day across all types. The red-flag follow-up is the only exception and even it respects quiet hours.
- After 10 unanswered daily anchors, drop to weekly automatically. Never escalate frequency to win someone back.
- Quiet hours on by default (22:00 to 08:00 local).
- Frequency and routine-anchor controls are one tap from the home screen.
- Never mention losing anything. No streak threats, no guilt, no alarm words. The kindness test applies to every notification string.

## Red-flag rules (server-side)

Trigger the "book your GP now, here is NHS 111" prompt when any of these occur:
- Blood logged on 2 or more days within 14 days
- Any bowel habit change persisting 21 days or more
- Unexplained weight change and fatigue together
- Dark or black stools logged once

The prompt is calm, appears once per episode, and never names a condition.

## i18n

- The language dropdown appears at onboarding. All UI strings go through the i18n layer from day one. No hardcoded copy in components.
- Launch languages: English plus at least one demo language. Tagalog is verified by a team member.
- The GP report always renders in English. The Say flow accepts any language Claude can parse.

## Conventions

- Repo layout: ui/ is the React app (Vite). backend/ is the FastAPI service: main.py (routes), services/ (pattern_detective, doctor_summary, citizen_science, gamification, home_greeting), repository/ (Supabase access), domain/ (models), core/ (RAG), analysis/.
- The root TypeScript scaffold (src/, server/, Drizzle) was retired on 2026-07-08 when the team converged on ui/ plus backend/. It lives in git history at commit 3c109f7 and earlier.
- Deploy is Render via render.yaml: one web service builds ui/, then uvicorn serves the API and the built UI together.
- Do not commit __pycache__, .pyc files, .vscode, or any .env.
- Commit style is short and imperative, for example "add streak freeze logic"

## Team

Kate, Aanya, Veronica, Ana-Iulia, Janelle. ZOE Hackathon, July 2026.
