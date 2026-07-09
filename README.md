# GutCheck

**Track the symptoms nobody talks about. Walk into your GP with evidence.**

Colon cancer is rising fastest in people under 50, and its early warning signs are
exactly the ones people are too embarrassed to track, mention, or remember
accurately. GutCheck makes bowel-health logging quick and private, then turns the
history into a clean report a GP can act on in the first minute of the appointment.

Built for the ZOE Women in Tech Hackathon, July 8 to 9, 2026, London, by Kate,
Aanya, Veronica, Ana-Iulia and Janelle.

The product never diagnoses. It records symptoms, spots patterns, and when a
pattern matches a known red flag it says one calm thing: book your GP now, here is
an NHS 111 link. A clinician interprets.

---

## Contents

- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Backend](#backend)
- [Data model](#data-model)
- [Security model](#security-model)
- [Local development](#local-development)
- [Deployment](#deployment)
- [Known gaps](#known-gaps)
- [Roadmap](#roadmap-post-mvp-do-not-build-yet)

---

## How it works

Three ways to log a symptom, all landing in the same canonical vocabulary:

- **Tap** — a fast grid: blood, changed bowel habit, pain, bloating, fatigue,
  weight change, plus a Bristol-style stool picker. A "More symptoms" reveal
  covers nausea, vomiting, appetite loss, mucus, and an Other free-text field.
- **Snap** — a food photo with mocked, clearly-labelled nutrition context.
- **Say** — a chat with Lumi. The user writes in any language; a backend LLM
  call extracts the same canonical English symptom ids the tap grid uses, so a
  symptom logged in Tagalog behaves identically downstream to one tapped in
  English, and the user confirms before anything saves.

```mermaid
flowchart LR
    A[Create account] --> B[Onboarding profile]
    B --> C{Daily log}
    C -->|Tap| D[Symptom grid]
    C -->|Snap| E[Food photo, mocked]
    C -->|Say| F[Chat with Lumi]
    D --> G[Personal trends]
    E --> G
    F --> G
    G --> H[GP report: PDF or email]
    H --> C
    G -->|Red-flag rule matches| I[Calm prompt: book your GP, NHS 111 linked]
```

## Architecture

GutCheck is one FastAPI service (`backend/`) backed by Supabase (Auth + Postgres),
with an LLM layer for chat, symptom extraction, trend narration and GP-report
writing.

**There are currently two frontend surfaces**, both talking to the same API:

- **`design_finish/`** — static HTML/CSS/vanilla JS. No build step, no
  framework. This is where active feature work has happened: every screen is
  wired to the real API (no mocked data), and it is what a `python -m http.server`
  style dev proxy serves during local development (see
  [Local development](#local-development)).
- **`ui/`** — the original React 19 + Vite + TypeScript scaffold. `render.yaml`
  builds this and FastAPI serves the built output as static files in
  production (see [Deployment](#deployment)). Bringing `ui/` to parity with
  `design_finish/` is outstanding work, not yet done.

```mermaid
flowchart TB
    subgraph Frontend
        DF[design_finish/ — static HTML+JS, actively developed]
        UIR[ui/ — React+Vite+TS, deploy target]
    end
    subgraph Backend [FastAPI, backend/main.py]
        API[/api/* routes/]
        REPO[repository/ — Supabase access layer]
        SVC[services/ — business logic]
        RAG[core/rag.py — Chroma + OpenAI]
    end
    subgraph Supabase [Supabase, team account]
        AUTH[Auth]
        DB[(Postgres: user_profiles, symptom_logs, reports)]
    end
    subgraph External
        OPENAI[OpenAI, via LangChain]
        SMTP[SMTP, GP report email]
    end
    DF --> API
    UIR --> API
    API --> REPO --> DB
    DF -.Supabase JS client, direct.-> AUTH
    API --> SVC
    SVC --> RAG --> OPENAI
    SVC --> SMTP
```

The OpenAI key never touches the client; every AI call (chat, symptom
extraction, trend narration, GP summary) goes through `backend/`. Auth is
Supabase Auth on the client (`@supabase/supabase-js`), with the resulting
`user_id` sent to the API — see [Security model](#security-model) for the
caveat on that.

### A tap-logged symptom, end to end

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant API as FastAPI /api/symptoms
    participant DB as Supabase
    U->>FE: taps Blood, Pain, severity 3
    FE->>API: POST /api/symptoms {user_id, symptoms, severity}
    API->>DB: fetch profile (age, ethnicity, gender — never from client)
    API->>DB: insert symptom_logs row, profile fields snapshotted server-side
    API->>API: RedFlagService.check(user_id) — 4 rules, see below
    alt a rule matches and it's a new episode
        API->>DB: update_red_flag_state(user_id, rule, now)
        API-->>FE: {status: "logged", red_flag: true}
        FE-->>U: calm prompt, book your GP, NHS 111 link
    else
        API-->>FE: {status: "logged", red_flag: false}
    end
```

### A chat ("Say") message, end to end

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend chat
    participant API as FastAPI /api/chat
    participant RAG as LumiRAG (Chroma + OpenAI)
    participant EX as SymptomExtractor (OpenAI)
    U->>FE: types in any language
    FE->>API: POST /api/chat {question, history, demographic}
    par
        API->>RAG: answer(question) — retrieves from backend/knowledge-base/
        RAG-->>API: reply, in the user's language
    and
        API->>EX: extract(question) — any language in, canonical English ids out
        EX-->>API: ["blood", "bloating"]
    end
    API-->>FE: {answer, sources, extracted_symptoms}
    FE-->>U: shows reply + a "looks good to save?" confirm card
    U->>FE: confirms
    FE->>API: POST /api/symptoms {symptoms: extracted_symptoms, input_mode: "say"}
```

## Repository layout

```
backend/
  main.py                  FastAPI app: every /api/* route lives here
  repository/               only layer allowed to touch Supabase directly
    user_repository.py       user_profiles table
    symptom_repository.py    symptom_logs table, plus community-stats queries
    report_repository.py     reports table
  services/                 business logic, no direct DB access
    red_flags.py              the 4 server-side red-flag rules
    symptom_extractor.py      free-text -> canonical symptom ids (any language)
    pattern_detective.py      personal trend narration + proactive insights
    doctor_summary.py         GP-facing narrative (third-person, see below)
    report_document.py        PDF (fpdf2) + email body rendering
    email_sender.py           SMTP send for "Share with GP"
    gamification.py           streak, points, level, badges — computed, not stored
    home_greeting.py          rotating, time-of-day-aware home greeting
    citizen_science.py        anonymous cohort comparisons
  domain/                   plain dataclasses — the shape of a record, no I/O
  core/rag.py               Lumi's chat brain: Chroma vector store + OpenAI
  knowledge-base/           source markdown the RAG index is built from
  vector_db/                Chroma persistence (rebuild with ingest.py)
  ingest.py                 rebuilds vector_db/ from knowledge-base/
  analysis/                 exploratory modules, not yet wired into main.py

design_finish/              active static-HTML frontend (see Architecture)
  assets/app.js               single shared script for every page
  01-register.html … 14-sign-in.html

ui/                        React + Vite + TypeScript scaffold (deploy target)

supabase/
  add_onboarding_columns.sql  the migration that must be run — see below
  rls.sql                     defense-in-depth RLS — see Known gaps, not yet aligned

render.yaml                deploy config (see Deployment)
CLAUDE.md                  full product spec: UX rules, copywriting rules,
                            gamification spec, red-flag spec, notification spec
```

## Backend

Every route lives in `backend/main.py`. All of them are stateless request
handlers; app-level singletons (`rag`, `symptom_repo`, `user_repo`, `report_repo`,
`pattern_detective`, `doctor_summary`, `citizen_science`, `home_greeting`,
`gamification`, `red_flags`, `symptom_extractor`) are constructed once at import
time and injected by closure.

| Route | Purpose |
|---|---|
| `POST /api/symptoms` | Log a check-in. Snapshots age/ethnicity/gender from the server-side profile (never trusts the client for these). Runs the red-flag check and returns `red_flag: true/false`. |
| `POST /api/profile` / `GET /api/profile/{id}` | Save/read the onboarding profile. |
| `GET /api/history/{id}` | Full symptom log history for a user. |
| `GET /api/trends/{id}` | LLM-written comparison of recent vs. earlier logs, plus highlights. |
| `GET /api/reflection/{id}` | Short evening journal-style reflection. |
| `GET /api/stats/{id}` | Gamification: streak (consecutive distinct days), points, level, badges — all computed from `symptom_logs`, no separate table. |
| `GET /api/greeting/{id}` | Rotating, time-of-day-aware home/log-page greeting. |
| `GET /api/insights/{id}` | Up to 3 proactive pattern cards, pure data analysis, no LLM. |
| `GET /api/summary/{id}` | GP-facing narrative + suggested questions. |
| `GET /api/red-flag/{id}` | Read-only red-flag status check (never reveals which rule). |
| `POST /api/report/generate` | Builds and persists a GP report (narrative + questions). |
| `GET /api/report/pdf/{id}` | Renders the same report as a downloadable PDF (fpdf2). |
| `POST /api/report/email` | Emails the PDF to the saved GP address via SMTP; returns a clear error if SMTP isn't configured, never fails silently. |
| `GET /api/community-stats` | Anonymous cohort stats (bloating rate, common Bristol type, co-occurrence, report-rate), filtered by ethnicity/gender/age band. Aggregates only, never rows. |
| `POST /api/patterns` | "X% of people like you also logged this" for a specific symptom set. |
| `GET /api/community-impact` | Aggregate community size/impact numbers. |
| `POST /api/chat` | Lumi's chat: RAG answer (any language in, same language out) + server-side symptom extraction (any language in, canonical English ids out), run in parallel. |
| `GET /api/public-config` | Exposes the Supabase URL and anon key to the client (the only intentionally public secrets). |

### The red-flag rule engine (`services/red_flags.py`)

Runs on every symptom save, server-side only. Four rules, matching CLAUDE.md
exactly:

1. Blood logged on 2+ distinct days within the last 14 days.
2. Dark or black stool logged once (`stool_colour` or free-text notes).
3. `changed_bowel_habit` spanning 21+ days between first and last occurrence.
4. Weight change and fatigue both logged within 7 days of each other.

A match returns an internal rule id, never a condition name. `main.py` tracks
the last rule shown and when, on the profile, so the same episode's prompt
never repeats within 30 days.

### The chat brain (`core/rag.py` + `services/symptom_extractor.py`)

`LumiRAG` retrieves from a Chroma vector store built from
`backend/knowledge-base/` (`symptoms/` and `doctor_questions/`, rebuilt via
`python backend/ingest.py`), and always replies in whatever language the
user's latest message was in. `SymptomExtractor` runs independently on the
same message, classifying it into the fixed vocabulary (`stool, blood, pain,
bloating, nausea, fatigue, weight, stress, mood, medication, other`) regardless
of language, with an English-keyword fallback if no `OPENAI_API_KEY` is set.

## Data model

Source of truth is the team Supabase project. `backend/repository/` is the only
layer allowed to touch it directly.

```mermaid
erDiagram
    user_profiles ||--o{ symptom_logs : "user_id"
    user_profiles ||--o{ reports : "user_id"
    user_profiles {
        text user_id PK
        text name
        int age
        text ethnicity
        text gender
        bool smoker
        numeric weight
        numeric height_cm
        bool family_history
        text gp_name
        text gp_email
        text emergency_contact
        text red_flag_last_rule
        timestamptz red_flag_last_shown_at
    }
    symptom_logs {
        text user_id FK
        text[] symptoms
        int severity "1-5"
        text notes
        int age "snapshotted server-side"
        text ethnicity "snapshotted server-side"
        text gender "snapshotted server-side"
        smallint bristol_type
        text stool_colour
        text input_mode "tap | snap | say"
        timestamptz created_at
    }
    reports {
        uuid id PK
        text user_id FK
        date period_start
        date period_end
        text language
        text narrative
        jsonb questions
        text pdf_path
        bool gp_shared
        timestamptz created_at
    }
```

Every table carries `user_id`, and it's never optional. `symptom_logs`
duplicates `age/ethnicity/gender` from `user_profiles` deliberately: it lets
`GET /api/community-stats` and `POST /api/patterns` filter cohorts directly on
`symptom_logs` without a join, and the values are snapshotted server-side from
the verified profile, not taken from the client, so they can't be forged.

Repository `save()`/`log()` calls handle schema drift gracefully: on a
missing-column error from PostgREST, they parse the specific column name out
of the error and retry without just that column, rather than falling back to
some fixed legacy payload — so a field that already exists in the DB never
silently stops persisting just because a different, newer column is still
missing.

Run **`supabase/add_onboarding_columns.sql`** once against the Supabase
project (SQL editor or `supabase db push`) — it adds every column above that
isn't part of the original scaffold, plus the `reports` table. Until it's run,
the repositories degrade gracefully (drop the missing column, keep going) but
those fields simply won't persist.

## Security model

- The OpenAI key never touches the client. Every AI/LLM call routes through
  `backend/`, key read from `backend/.env` (gitignored) or Render env vars.
- Supabase Auth manages sessions client-side; `design_finish/assets/app.js`
  gates every route on a real session (`enforceRouteAuth()`) and caches the
  profile in `localStorage`.
- Aggregate endpoints (`/api/community-stats`, `/api/patterns`,
  `/api/community-impact`) return only anonymised counts and percentages,
  never individual rows.
- **Known gap:** `backend/main.py` currently trusts the client-supplied
  `user_id` on every route rather than deriving it from a verified Supabase
  Auth token — there is no bearer-token check server-side yet. This means, as
  written, one user's `user_id` could read or write another's data if guessed
  or intercepted. Fixing this (verify the Supabase JWT server-side, derive
  `user_id` from it, ignore any client-supplied value) is the top priority
  before any real demo or deploy with real user data.
- `supabase/rls.sql` is a defense-in-depth script but currently references
  table names (`profiles`, `food_logs`, `streaks`) that don't match the real
  schema (`user_profiles`, `symptom_logs`, `reports` — `food_logs` and
  `streaks` don't exist as tables; gamification is computed from
  `symptom_logs` on the fly). It needs to be rewritten against the real table
  names before it does anything.

## Local development

### Backend

```bash
cp .env.example backend/.env   # fill in OPENAI_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY
pip install -r backend/requirements.txt
cd backend
python ingest.py               # builds vector_db/ from knowledge-base/, once
uvicorn main:app --reload --port 8000
```

`uvicorn --reload` can be unreliable on Windows (WatchFiles logs "Reloading…"
but never actually restarts the worker). If a change doesn't seem to take
effect, kill it and start a fresh instance on a new port rather than trying to
reuse the old one.

### Frontend — design_finish/ (the actively developed surface)

`design_finish/` has no build step and no dev server of its own; serve it with
any static file server that also proxies `/api/*` to the backend (its fetch
calls use relative paths, e.g. `fetch("/api/symptoms")`). A minimal example:

```python
# serve_design_finish.py
import http.server, socketserver, urllib.request

ROOT, BACKEND, PORT = "design_finish", "http://127.0.0.1:8000", 5500

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw): super().__init__(*a, directory=ROOT, **kw)
    def do_GET(self):
        if self.path.startswith("/api/"): return self._proxy()
        super().do_GET()
    do_POST = do_PUT = do_DELETE = lambda self: self._proxy()
    def _proxy(self):
        req = urllib.request.Request(BACKEND + self.path, method=self.command,
            data=self.rfile.read(int(self.headers.get("Content-Length", 0)) or 0) or None)
        with urllib.request.urlopen(req) as r:
            self.send_response(r.status); self.end_headers(); self.wfile.write(r.read())

socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as httpd:
    print(f"http://localhost:{PORT}"); httpd.serve_forever()
```

```bash
python serve_design_finish.py
# open http://localhost:5500/01-register.html
```

### Frontend — ui/ (React, the deploy target)

```bash
cd ui
npm install
npm run dev
```

### Supabase setup

1. Create the project, get its URL and anon key into `.env`.
2. Run `supabase/add_onboarding_columns.sql` once (SQL editor or
   `supabase db push`) — required for GP details, smoker/weight/family
   history, Bristol type, stool colour, input mode, and the `reports` table to
   persist at all.
3. `supabase/rls.sql` needs its table names fixed before it's safe to run —
   see [Known gaps](#known-gaps).

## Deployment

`render.yaml` defines one Render web service: it builds `ui/` (`npm ci && npm
run build`), installs `backend/requirements.txt`, then runs `uvicorn
main:app` from `backend/`, which serves the built `ui/dist` as static files
alongside the API. `design_finish/` is not part of the deploy path; it is a
local/demo-only surface today.

Environment variables (set in the Render dashboard, never committed):
`OPENAI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CORS_ORIGINS`, and
optionally `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` /
`SMTP_FROM` for "Share with GP" email.

## Known gaps

Tracked honestly rather than hidden:

- **Auth is not verified server-side.** See [Security model](#security-model)
  — the top priority before any real deployment.
- **`ui/` is behind `design_finish/`.** The React app is the deploy target but
  the static prototype is where every feature has actually been built and
  wired to the live API. Porting `design_finish/` into `ui/` is outstanding.
- **`supabase/rls.sql` doesn't match the real schema** and will silently do
  nothing useful (or error) as written.
- **ElevenLabs speech-to-text is not implemented.** The "Say" flow accepts
  typed text only today; voice input is planned but not built.
- **ZOE nutrition context on food photos is fully mocked**, clearly labelled
  as simulated, per the MVP scope.
- **`backend/analysis/`** (`cohort_report.py`, `export.py`, `kb_feedback.py`,
  `notes_nlp.py`, `temporal_patterns.py`) exists but isn't wired into any
  route yet.
- **SMTP is optional.** Without it configured, "Share with GP" returns a
  clear "not configured" error rather than failing silently — but no report
  email can actually send until it's set up.

## Roadmap (post-MVP, do not build yet)

Stool photo analysis, a full always-on voice agent, additional languages
beyond the launch set, an animated Lumi, and a GP-side live viewing link so
the report is a live page instead of a static PDF. See `CLAUDE.md` for the
full product spec this app is built against, including the gamification
spec, copywriting rules, and notification spec.

---

Built by the GutCheck team — Kate, Aanya, Veronica, Ana-Iulia and Janelle.
ZOE Hackathon, July 8 to 9, 2026.
