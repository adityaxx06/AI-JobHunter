<div align="left">

# AI-JobHunter

**Live Link :** https://ai-job-hunter-olive.vercel.app/

**An AI-powered job and internship radar for India.**

It finds fresher jobs and internships twice a day, scores each one against
your profile with Gemini, and emails you the best matches.

![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?logo=supabase&logoColor=white)
![Gemini](https://img.shields.io/badge/Google-Gemini-8E75B2?logo=googlegemini&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-yellow)

</div>

---

## Table of contents

- [About](#about)
- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Turn on login](#turn-on-login)
- [Deploy](#deploy)
- [Usage](#usage)
- [API reference](#api-reference)
- [Running tests](#running-tests)
- [Security and privacy](#security-and-privacy)
- [Documentation](#documentation)
- [License](#license)

## About

Looking for a first job means checking LinkedIn, Naukri, Internshala and
dozens of company career pages every day. Most listings turn out to be
senior roles, foreign-only roles, duplicates or outright scams.

AI-JobHunter does that searching for you. It collects listings from trusted
sources, keeps only roles open to candidates in India (remote first), asks
Gemini how well each one fits your skills and how trustworthy it looks, and
sends you a short email with the best matches every morning and evening. A
web dashboard lets you browse everything it found, save jobs and track your
applications.

It never applies to jobs on your behalf. You read the listing and apply on
the original site.

## Features

### Job discovery
- Collects jobs from **Google Jobs** (via SerpApi, which covers LinkedIn,
  Naukri, Indeed and Internshala listings), **Adzuna**, **Himalayas**,
  **Jobicy**, and company job boards on **Greenhouse**, **Lever** and
  **Ashby** found through **Tavily** web search.
- Cleans every listing into one format and removes duplicates.
- Drops roles restricted to other countries before anything is saved.

### AI matching
- A rule-based prefilter rejects senior titles and roles asking for 3+ years
  of experience.
- **Gemini** scores each new job with a match score, a trust score (scam
  signals lower it), a verdict (Apply, Consider, Review or Avoid), the skills
  you match, the skills you are missing, and a short reason.
- Jobs are ranked from the stored scores, so browsing the dashboard never
  calls the AI. Only the apply kit and resume upload do, when you click.

### Daily email digest
- Runs at 08:00 and 19:00 through Windows Task Scheduler.
- Remote roles come first; India on-site roles appear only when the match is
  strong.
- Includes hiring news: company fresher drives and internship programs,
  summarised by Gemini.
- Set a minimum stipend on your profile and jobs whose listed pay is below
  it are left out. Jobs with no pay listed stay in, marked "Pay not listed".
  Pay is read from the listing, for example Google Jobs' salary line or
  "Stipend: ₹15,000/month" in the description.
- Reminders from your application tracker: interviews and tests in the next
  3 days (worth an email on their own), and in the morning email,
  applications with no update for a week.
- Each job and news item is emailed once. Every run also saves an HTML
  preview of the email.
- If the database or internet is down when a run starts (for example, right
  after the laptop wakes), it waits about 5 minutes, then stops before
  searching and reports the run as failed.

### Dashboard

| Page | What it shows |
|---|---|
| **Dashboard** | New jobs, AI verdicts, match quality, jobs found per day, top matches, hiring news, top locations, skills to learn and recent digest runs |
| **Jobs** | Every job found, with search, sort and filters (work mode, match %, AI verdict, role, location, trust, job type) |
| **Job details** | Match gauge, trust score, why it matches, skills to strengthen, an apply kit, the full description, and Apply (Quick apply) / Save / Track buttons |
| **Saved** | Bookmarked jobs, with "Mark applied" |
| **Applications** | A board with Saved, Applied, Assessment, Interview, Offer and Closed columns, plus notes, the date of the next step, a "Follow up" tag after a quiet week and removal |
| **News** | Hiring news, filterable by type, company and date |
| **Profile** | Skills, target roles, locations, job preferences, and your projects and experience |

A public landing page at `/` explains the project to visitors. With login
turned on, every other page needs you to sign in (email and password, with a
"Forgot password?" email link); see [Turn on login](#turn-on-login).

The sidebar shows when the next email digest is due and how the last run
went: done, failed, or missed (for example, the laptop was off at 08:00).
Every run is recorded in `automation/logs/run_history.json` and, after
migration 006, copied to the database so a hosted API can show it too.

Light and dark themes, a `Ctrl+K` quick search, and layouts that work on a
phone.

### Apply kit
- On a job's page, **Prepare my application** asks Gemini for help with that
  one job: why you fit, the skills to put first, gaps with honest advice,
  resume points rewritten from your projects, a short cover note and likely
  interview questions. Each part has a Copy button.
- It runs only when you click, one Gemini call each time. The kit is kept in
  your browser, so opening the job again costs nothing.
- The AI only uses facts from your profile. Skills it suggests putting first
  are checked against your profile, and your name, email and phone are never
  sent (your name is added to the cover note in the browser).
- Interview questions open on their own once the job reaches Assessment or
  Interview on your board.
- **Quick apply:** with a kit ready, Apply copies your cover note before it
  opens the job's site. When you come back to the tab, the page asks "Did you
  apply?", and Yes moves the job to Applied on your board. You still submit
  the application on the job's site yourself.

### Resume upload
- Upload a PDF, DOCX or TXT resume and Gemini suggests skills, roles and
  projects to add to your profile.
- Nothing changes until you review the suggestions and apply them. The file
  is read in memory and never stored.

## How it works

```
 Job sources                     Worker (Python, runs on a schedule)
 ───────────                     ───────────────────────────────────
 Google Jobs (SerpApi) ─┐
 Adzuna                 │        1. Collect jobs, clean them, remove duplicates
 Himalayas, Jobicy      ├──────▶ 2. Drop jobs not open to India
 Company boards         │        3. Save new jobs to the database
 (Greenhouse, Lever,    │        4. Score each new job with Gemini
  Ashby, found via      │        5. Collect hiring news (Tavily + Gemini)
  Tavily search)       ─┘        6. Pick the best jobs and email the digest
                                          │
                                          ▼
                                 Supabase (PostgreSQL)
                                          │
                                          ▼
                                 FastAPI backend (port 8001)
                                          │
                                          ▼
                                 Next.js dashboard (port 3000)
```

1. **Collect.** The worker asks each enabled source for fresher and intern
   roles that match your target roles. Tavily finds company job boards, plus
   LinkedIn, Indeed and Internshala listings that are kept as links only.
2. **Filter.** Foreign-only roles are dropped, and the prefilter removes
   senior roles.
3. **Save.** New jobs are stored in PostgreSQL; jobs already seen are
   updated, not duplicated.
4. **Score.** Gemini analyses each new job against your profile. The number
   of AI calls per run is capped.
5. **News.** Tavily searches for hiring announcements; Gemini screens and
   summarises them.
6. **Email.** Remote roles need a match of at least 60 and India on-site roles
   at least 70. Postings older than 7 days, "Avoid" verdicts, low-trust jobs
   and jobs paying below your minimum stipend are left out.

Each step is isolated, so one failing source never stops the rest of the
run. A run without the live switch is a dry run: it searches and writes the
email preview, but saves nothing, calls no AI and sends nothing.

## Tech stack

| Layer | Technology |
|---|---|
| Dashboard | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS 3, Framer Motion |
| API | FastAPI, Pydantic, Uvicorn |
| Worker | Python 3.11 (standard library first) |
| Database | PostgreSQL on Supabase, accessed with psycopg 3 and plain parameterised SQL |
| AI | Google Gemini |
| Search and data | SerpApi (Google Jobs), Tavily, Adzuna, Himalayas, Jobicy, Greenhouse, Lever, Ashby |
| Email | SMTP (for example, Gmail) |
| Scheduling | Windows Task Scheduler |
| Testing | pytest, Vitest |

## Project structure

```
AI-JobHunter/
├── frontend/          Next.js dashboard
│   ├── app/           landing page, (auth) sign-in pages, (app) dashboard pages
│   ├── components/    UI components
│   └── lib/           API client and helpers
├── backend/           FastAPI app
│   └── app/
│       ├── api/routes/        REST endpoints
│       ├── db/repositories/   SQL queries
│       └── schemas/           request and response models
├── worker/            the scheduled job hunter
│   ├── sources/       one connector per job source
│   ├── processors/    normalise, deduplicate, filter, score
│   ├── news/          hiring news collection
│   ├── notifications/ email digest
│   ├── pipelines/     daily run, ingestion, intelligence, ranking
│   └── main.py        command line entry point
├── ai/                Gemini provider and prompts
├── api/index.py       entry point for the API on Vercel
├── supabase/          database migrations and sample profile
├── automation/        Task Scheduler scripts and run logs
├── docs/              detailed technical notes
├── requirements.txt   the API's Python packages (also what Vercel installs)
└── start_dashboard.ps1   starts the API and the dashboard together
```

## Getting started

### Prerequisites

- Python 3.11
- Node.js 18 or newer
- A Supabase project (the free tier is enough)
- API keys for the features you want (see [Configuration](#configuration))

### 1. Clone and configure

```powershell
git clone https://github.com/adityaxx06/JobHunter.ai.git
cd JobHunter.ai
copy .env.example .env
```

Fill in `.env` with your keys. It is ignored by git; never commit it.

### 2. Set up the database

In the Supabase SQL editor, run these files in order:

1. `supabase/migrations/001_initial_schema.sql`: tables, indexes and row-level security
2. `supabase/migrations/002_hiring_news.sql`: hiring news table
3. `supabase/migrations/003_application_next_step.sql`: the date of an
   application's next step (interview, test or call)
4. `supabase/migrations/004_profile_projects.sql`: the Projects & experience
   box the apply kit uses for resume points
5. `supabase/seed.sql`: a sample fresher profile that the dashboard uses
6. `supabase/migrations/005_login_owner.sql`: one profile per account and
   owner-only row-level security. Needed for login; harmless without it
7. `supabase/migrations/006_run_history.sql`: the daily-run history, so an
   API hosted elsewhere (for example on Vercel) can show the run status

Then copy the database connection string into `.env` as `DATABASE_URL`.

### 3. Install dependencies

```powershell
# API and worker
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
cd ..

# Dashboard
cd frontend
npm ci
cd ..
```

The backend requirements also cover the worker, so run worker commands with
this virtual environment active.

### 4. Run the dashboard

On Windows, one command starts everything:

```powershell
.\start_dashboard.ps1
```

It opens the API and the website in two windows, then opens
http://localhost:3000/dashboard. Close the two windows to stop.

On any OS, start them in two terminals instead:

```bash
# terminal 1: from the repo root, with the virtual environment active
python -m uvicorn app.main:app --app-dir backend --port 8001

# terminal 2
cd frontend
npm run dev
```

The interactive API docs are at http://127.0.0.1:8001/docs.

## Configuration

All settings live in `.env`. `.env.example` lists every option with a safe
default.

### API keys

| Setting | Used for | Where to get it |
|---|---|---|
| `DATABASE_URL` | Saving jobs, the dashboard | Supabase, Project settings > Database |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Job scoring, news summaries, resume upload | [Google AI Studio](https://aistudio.google.com) |
| `SERPAPI_API_KEY` | Google Jobs source | [serpapi.com](https://serpapi.com) |
| `TAVILY_API_KEY` | Company job boards, hiring news | [tavily.com](https://tavily.com) |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Adzuna source (optional) | [developer.adzuna.com](https://developer.adzuna.com) |
| `SMTP_USERNAME`, `SMTP_PASSWORD`, `EMAIL_TO` | Sending the email | For Gmail, create an app password |

### Feature switches

Every feature is off by default. Turn on what you need:

| Switch | Turns on |
|---|---|
| `GOOGLE_JOBS_ENABLED`, `ADZUNA_ENABLED`, `HIMALAYA_ENABLED`, `JOBICY_ENABLED` | Each job source |
| `SEARCH_PROVIDER=tavily` and `ENABLE_LIVE_INGESTION=true` | Company job boards found through Tavily |
| `PERSIST_DISCOVERY=true` | Saving jobs to the database |
| `AI_ENABLED=true` | Gemini scoring |
| `NEWS_ENABLED=true` | Hiring news |
| `EMAIL_ENABLED=true` | Sending the email |

### Digest settings

| Setting | Default | Meaning |
|---|---|---|
| `NOTIFY_MIN_SCORE` | 60 | Minimum match for remote roles |
| `NOTIFY_ONSITE_MIN_SCORE` | 70 | Minimum match for India on-site roles |
| `NOTIFY_MAX_JOBS` | 20 | Most jobs in one email |
| `NOTIFY_MAX_ONSITE` | 8 | Most on-site jobs in one email |
| `NOTIFY_FOLLOW_UP_DAYS` | 7 | Days at "Applied" with no update before a follow-up reminder (0 turns it off) |
| `LATEST_MAX_AGE_DAYS` | 7 | Oldest posting age to include |
| `NEWS_MAX_ITEMS` | 8 | Most news items per run |
| `AI_MAX_JOBS_PER_RUN` | 20 | Most jobs scored by Gemini per run |

## Turn on login

Login is off until you turn it on, so a fresh copy works without an account.
Turn it on before the website can be reached from anywhere but your own
computer. It's for one owner: sign-ups stay off, and you create your account
yourself.

**1. In the Supabase dashboard** (about 10 minutes):

1. **Authentication > Sign In / Providers:** keep **Email** on and turn
   **Allow new users to sign up** off.
2. **Authentication > Users > Add user > Create new user:** your email and a
   strong password, with **Auto Confirm User** ticked.
3. **Authentication > URL Configuration:** set **Site URL** to
   `http://localhost:3000`, and add `http://localhost:3000/auth/confirm` to
   **Redirect URLs**. (Once the site is online, use its address instead.)
4. **Authentication > Emails > Reset Password:** replace the link in the
   template with the line below. The reset link then works in any browser,
   not only the one you asked from.

   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Reset your password</a>
   ```

5. Recommended: **Authentication > Emails > SMTP Settings**, with your Gmail
   app password (host `smtp.gmail.com`, port 587). Supabase's built-in sender
   only sends a few emails an hour.

**2. In the SQL editor:** run `supabase/migrations/005_login_owner.sql`, then
link the profile to your account. Your user id is on the
**Authentication > Users** page.

```sql
UPDATE public.profiles SET user_id = '<your user id>'
WHERE id = '11111111-1111-1111-1111-111111111111';
```

**3. Switch it on:**

- In `.env`: `AUTH_ENABLED=true`, with `SUPABASE_URL` filled in. If
  **Project settings > JWT Keys** shows your project still uses the legacy JWT
  secret, also set `SUPABASE_JWT_SECRET`.
- In `frontend/.env.local`: `NEXT_PUBLIC_SUPABASE_URL` (the same URL) and
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the anon or publishable key from
  **Project settings > API Keys**). Never the service role key.
- Restart with `.\start_dashboard.ps1`.

**4. Check it:** open http://localhost:3000 and sign in. Then try a wrong
password, the "Forgot password?" email, and Sign out (bottom of the sidebar).
`curl http://127.0.0.1:8001/api/runs` should answer 401.

If the website asks for a login but the API still has `AUTH_ENABLED` off, the
dashboard shows a red warning, because the API would still be open. If you're
signed in but no profile is linked, the dashboard shows the `UPDATE` line with
your user id filled in.

To turn login off again, set `AUTH_ENABLED=false` and remove the two
`NEXT_PUBLIC_SUPABASE_*` lines.

## Deploy

The website and the API run on Vercel as two projects made from this
repository. The database and login stay on Supabase, and the daily digest
keeps running on your computer (Task Scheduler). Vercel's free Hobby plan is
enough.

Before you start, [turn on login](#turn-on-login) and check that it works
locally, and run `supabase/migrations/006_run_history.sql` so the hosted
dashboard can show the run status.

**1. The API.** In Vercel, **Add New > Project** and import this repository.

- **Root Directory:** the repository root. **Framework Preset:** FastAPI.
  Vercel installs `requirements.txt` and serves `api/index.py` with
  Python 3.12 (`.python-version`).
- **Environment Variables:**

  | Name | Value |
  |---|---|
  | `DATABASE_URL` | Supabase **Connect > Session pooler** string. Vercel can't reach the direct connection, which is IPv6-only |
  | `SUPABASE_URL` | your project URL |
  | `AUTH_ENABLED` | `true` |
  | `GEMINI_API_KEY`, `GEMINI_MODEL` | as in `.env` |
  | `API_DOCS` | `false` |
  | `FRONTEND_URL` | the website's address, once step 2 is done |

  The API doesn't use `SUPABASE_SERVICE_ROLE_KEY` or the worker's keys
  (SerpApi, SMTP), so leave them out.
- **Check:** `https://<your-api>.vercel.app/api/health` answers
  `{"status":"ok",...}`, and `/api/runs` answers 401.

**2. The website.** **Add New > Project** again, with the same repository.

- **Root Directory:** `frontend`. **Framework Preset:** Next.js.
- **Environment Variables:** `NEXT_PUBLIC_API_URL` (the API's address, no
  trailing slash), `NEXT_PUBLIC_SUPABASE_URL` and
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

**3. Connect them.**

- In the API project, set `FRONTEND_URL` to the website's address, for
  example `https://<your-site>.vercel.app`, then redeploy. Add
  `,http://localhost:3000` to keep using the local website with this API.
- In Supabase, **Authentication > URL Configuration:** set **Site URL** to the
  website's address and add `https://<your-site>.vercel.app/auth/confirm` to
  **Redirect URLs**. Keep the localhost entries for local use.

**4. Check it:** sign in, open the dashboard, ask for a password reset email,
and sign out.

Every push to `master` redeploys both projects. Resume uploads are limited
to 4 MB, below Vercel's request limit. The run status shows runs the worker
has copied to the database, which it does after every run once migration 006
is in place.

## Usage

### Run the digest

```powershell
python -m worker.main --test-email     # send a test email
python -m worker.main --daily          # dry run: preview only
python -m worker.main --daily --live   # full run: save, score and email
```

Every run writes the email to `automation/logs/digest-latest.html`, so you
can open it in a browser.

### Schedule it

```powershell
.\automation\schedules\install_task.ps1                         # 08:00 and 19:00
.\automation\schedules\install_task.ps1 -Times "07:30","20:00"  # your own times
.\automation\schedules\uninstall_task.ps1                       # remove the task
```

The task uses the `python` on your PATH. Pass `-Python <path>` to use another
one, such as `backend\.venv\Scripts\python.exe`. If the computer is off at a
scheduled time, the run starts when it is back on. Each run writes a log to
`automation/logs/`, and the newest 60 logs are kept.

On Linux or macOS, schedule `python -m worker.main --daily --live` with cron.

### Other worker commands

| Command | What it does |
|---|---|
| `python -m worker.main --readiness` | Shows which keys and database are configured, without any network calls |
| `python -m worker.main --discover --provider tavily --dry-run` | Previews Tavily discovery without saving |
| `python -m worker.main --enrich --limit 20` | Scores saved jobs that have not been scored yet |
| `python -m worker.main --daily --no-news --no-email` | Runs the daily job without news or email |

## API reference

All routes start with `/api`. Full request and response details are in the
interactive docs at `/docs`.

With login off (the default) the API serves the one built-in profile to
anyone who can reach it. With `AUTH_ENABLED=true`, every route except the
health checks needs `Authorization: Bearer <Supabase access token>`: no token
or a bad one gets 401, and a profile that isn't linked to your account gets
403.

| Area | Routes |
|---|---|
| Health | `GET /health`, `GET /db/health` (always open) |
| Account | `GET /me` (who is signed in, and which profile is theirs) |
| Jobs | `GET /jobs` (search, filters, sort, pagination), `GET /jobs/{job_id}` |
| Matches and ranking | `GET /matches/{profile_id}`, `GET /rankings/{profile_id}` |
| Dashboard | `GET /insights/{profile_id}?days=7\|30\|90`, `GET /news` |
| Saved jobs | `GET /saved-jobs/{profile_id}`, `GET /saved-jobs/{profile_id}/jobs`, `POST` / `DELETE /saved-jobs/{profile_id}/{job_id}` |
| Applications | `GET` / `POST /applications/{profile_id}`, `GET` / `PATCH` / `DELETE /applications/{profile_id}/{job_id}` |
| Profile | `GET` / `PATCH /profiles/{profile_id}`; add, edit and remove skills, roles and locations; `POST /profiles/{profile_id}/resume/parse` |
| Apply kit | `POST /apply-kit/{profile_id}/{job_id}` (one Gemini call per request) |
| Digest runs | `GET /runs` (recent runs, from `automation/logs/run_history.json` and the `run_history` table) |

## Running tests

```powershell
cd backend
python -m pytest -q                # API tests
cd ..
python -m pytest worker/tests -q   # worker tests
cd frontend
npm test                           # dashboard tests
```

Tests use fakes and never touch real data or paid APIs. Tests against live
services run only when you opt in with `RUN_GEMINI_LIVE_TESTS=true` or
`RUN_DB_INTEGRATION_TESTS=true`.

GitHub Actions runs the same tests, plus a type check and a production build
of the dashboard, on every push and pull request to `master`
(`.github/workflows/tests.yml`). It needs no secrets.

## Security and privacy

- **No auto-apply.** The project has no code that applies to jobs.
- **No scraping of protected sites.** LinkedIn, Indeed and Internshala results
  are kept as links you open yourself. There is no login bypass and no
  browser automation.
- **Secrets stay on the server.** API keys and the database URL are used only
  by the backend and the worker. The browser only knows the API address.
- **Resumes are not stored.** An uploaded resume is read in memory and
  discarded.
- **Login (when turned on).** Supabase Auth stores the password and handles
  rate limits, sessions and reset links; passwords never reach this project's
  code. The website sends you to sign in; separately, the API checks every
  request's token (signature, expiry, audience and issuer) and only serves
  the profile linked to your account. Sign-ups are off, so only accounts you
  create can sign in.
- **No account hints.** A failed sign-in doesn't say whether the email or the
  password was wrong, and "Forgot password?" answers the same way whether or
  not the email has an account.
- **Safe redirects.** After signing in you only ever return to a page on this
  site, never to an address taken from a link.
- **Browser protections.** Pages can't be shown inside other sites
  (clickjacking), and send only the site's address as the referrer.
- **Row-level security** is enabled on every user table in the database.
  After migration 005, a profile and everything attached to it can be read
  through Supabase's public key only by its signed-in owner.

## Documentation

| File | Topic |
|---|---|
| [docs/architecture.md](docs/architecture.md) | System design and key decisions |
| [docs/sources.md](docs/sources.md) | Every job source, its limits and settings |
| [docs/intelligence.md](docs/intelligence.md) | How Gemini scores a job |
| [docs/ranking.md](docs/ranking.md) | How jobs are ranked |
| [docs/job-schema.md](docs/job-schema.md) | Database tables |
| [docs/operations.md](docs/operations.md) | Running and troubleshooting |
| [automation/README.md](automation/README.md) | Scheduling details |

## License

Released under the [MIT License](LICENSE).
