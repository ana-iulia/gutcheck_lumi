# GutCheck

**Track the symptoms nobody talks about. Walk into your GP with evidence.**

Colon cancer is rising fastest in people under 50, and its early warning signs are exactly the ones we are too embarrassed to track, mention, or even remember accurately. GutCheck makes bowel-health logging quick, private, and honestly a little charming, then turns your history into a clean report your GP can act on in the first minute of the appointment.

We built GutCheck for the ZOE hackathon. ZOE already understands what goes into your gut. GutCheck watches what your gut says back.

We are a team of five, designers, engineers and product thinkers, and one of us was a cardiology nurse before moving into design. She has sat with too many patients whose "it's probably nothing" turned out to be something a three-week symptom log would have caught. This app is the tool we wish we could have handed them.

## What it does

**Log in under 20 seconds, three ways.**
- **Tap.** A fast grid for the symptoms that matter: blood, changed habits, pain, bloating, fatigue, weight change. Two taps and done.
- **Snap.** Photograph your food and ZOE's nutrition understanding gives every symptom its dietary context. Stool logging uses a visual Bristol-style grid, no camera required.
- **Say.** Tell Lumi, the in-app companion, how you feel in your own words and your own language. Lumi extracts the structured symptoms, confirms with you, and saves.

**See your trends.** Personal patterns over time, plus anonymous aggregate comparisons by age band, so "is this normal?" gets a real answer instead of a 2am search spiral.

**Hand your GP a report.** One tap shares or downloads your full history as a clean PDF. If you use the app in another language, the report generates in English for the clinician automatically.

**Keep the habit.** A logging streak and a small mascot named Lumi, who is encouraging on your best days and kind on your worst. Guilt has no place in healthcare.

## The user journey

```mermaid
flowchart LR
    A[Create account] --> B[Quick profile]
    B --> C{Daily log}
    C -->|Tap| D[Symptom grid]
    C -->|Snap| E[Food photo to ZOE]
    C -->|Say| F[AI chat or voice]
    D --> G[Personal trends]
    E --> G
    F --> G
    G --> H[GP report, share or download]
    H --> C
    G -->|Red flag pattern| I[Prompt: book your GP now, NHS 111 linked]
```

## Architecture

```mermaid
flowchart TB
    subgraph Client [React 19 + Capacitor]
        UI[Screens: Log, Trends, Report]
        SEC[Secure storage for tokens]
    end
    subgraph Railway [Railway Node server]
        FE[Static frontend from dist/]
        API[API routes under /api]
    end
    subgraph Supabase [Supabase, team account]
        AUTH[Auth]
        DB[(Postgres, RLS plus per-user filters)]
    end
    subgraph External
        CLAUDE[Claude API]
        EL[ElevenLabs voice]
        ZOE[ZOE nutrition]
        PDF[PDF generation]
    end
    UI --> AUTH
    UI --> API
    API --> DB
    API --> CLAUDE
    API --> EL
    API --> ZOE
    API --> PDF
```

The Claude and ElevenLabs API keys never touch the client. All AI and voice calls route through the server, every database query is filtered by the signed-in user's id, and row-level security is enabled on every table, because gut data deserves bank-grade privacy.

## How a spoken log becomes structured data

```mermaid
sequenceDiagram
    participant U as User
    participant App
    participant API as API route
    participant EL as ElevenLabs
    participant C as Claude
    U->>App: "Stomach's been off since Tuesday, saw some blood today"
    App->>API: voice clip
    API->>EL: speech to text
    EL-->>API: transcript
    API->>C: extract structured symptoms
    C-->>API: blood_in_stool, abdominal_discomfort, onset 3 days
    API-->>App: proposed log entry
    App->>U: Lumi confirms aloud, ElevenLabs voice
    U->>App: confirmed
    App->>API: save entry
    Note over App,API: red-flag check runs on save
```

## Data model

```mermaid
erDiagram
    USERS ||--|| PROFILES : has
    USERS ||--o{ SYMPTOM_LOGS : records
    USERS ||--o{ FOOD_LOGS : records
    USERS ||--o{ REPORTS : generates
    PROFILES {
        int age
        text sex
        bool smoker
        float weight
        text language
    }
    SYMPTOM_LOGS {
        text symptom_type
        text severity
        text input_mode
        timestamptz logged_at
    }
    FOOD_LOGS {
        text zoe_food_id
        jsonb nutrition_context
        timestamptz logged_at
    }
    REPORTS {
        daterange period
        text language
        text pdf_path
    }
```

## What GutCheck deliberately is not

GutCheck never diagnoses, never names a condition, and never delays care. It records, it spots patterns, and when a pattern matches known red flags, it says one calm thing: book your GP now, here is NHS 111. A clinician interprets. The app just makes sure they have something real to interpret.

## Quick start

```bash
# HTTPS
git clone https://github.com/janelletam-dev/gutcheck.git
# or SSH
git clone git@github.com:janelletam-dev/gutcheck.git

cd gutcheck
npm install
cp .env.example .env   # add your keys: Supabase, Claude, ElevenLabs
npm run dev            # frontend
npm run dev:api        # API server, in a second terminal
```

```bash
npm run build      # production build
npm start          # what Railway runs: one server for dist/ and /api
npx cap sync       # sync to native shells
npm run db:push    # apply Drizzle migrations to Supabase Postgres
```

## Stack

React 19, Vite 6, TypeScript, Tailwind CSS, Framer Motion, Capacitor, Hono on Railway, Supabase (Auth and Postgres) with Drizzle, Claude API, ElevenLabs voice, ZOE nutrition integration.

## Roadmap

Post-MVP: stool photo analysis, full voice agent, more languages, animated Lumi, and a GP-side viewing link so the report becomes a live page instead of a PDF.

---

Built by the GutCheck team, Kate, Aanya, Veronica, Ana-Iulia and Janelle. ZOE Hackathon, July 8 to 9, 2026.
