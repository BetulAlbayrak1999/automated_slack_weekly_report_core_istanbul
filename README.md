# Slack Weekly Report Generator

A Next.js web app, deployable on Vercel's free (Hobby) tier, that turns a team
member's check-in/check-out messages in your Slack `#attendance-and-tasks`
channel into a polished weekly report (**DOCX**) using your existing template.

## Features

- **Sign-in / sign-up** gate (Supabase Auth, email + password) so the app
  isn't open to the public — new accounts require an invite code set by the
  admin via an environment variable.
- **User picker** populated from your Slack workspace (searchable by name / handle / title).
- **Date range picker** with quick presets (this week, last week, last 7 / 14 / 30 days).
- **Live message preview** so you can double-check what will be summarized.
- **Multi-provider LLM** support (OpenAI / Anthropic / Google Gemini / DeepSeek) with
  runtime switching from the Settings panel — API keys come from environment variables.
- **Template-faithful DOCX** rendered via `docxtemplater` from your original template
  (fonts, headings, and bullet styles preserved).
- **Persisted settings** (channel, LLM provider/model, temperature, system prompt) in
  a Supabase table — survives serverless cold starts and redeploys, unlike a local file.
- **Bilingual reports (English / Arabic)** — the report language is auto-detected
  from the daily Slack messages. Arabic reports get localized headings
  (تقرير أسبوعي, إنجازات هذا الأسبوع, …) and bullets written in Arabic by the LLM.

> Earlier versions of this app also exported a PDF (via Puppeteer + a headless
> Chromium) and persisted settings to a local `data/settings.json` file. Both
> were removed to make the app deployable on Vercel: Puppeteer's bundled
> Chromium is too large / incompatible with Vercel's serverless runtime, and
> Vercel's filesystem is read-only and ephemeral, so a local settings file
> never survives a real deploy. DOCX-only + Supabase is the Vercel-friendly
> shape.

## 1. Prerequisites

- Node.js 20+ (tested with 24)
- A Slack user token (`xoxp-...`) with the scopes below
- An API key for at least one LLM provider
- A free [Supabase](https://supabase.com) project (settings storage + auth)

## 2. Create a Slack app & user token

1. Go to <https://api.slack.com/apps> → **Create New App** → *From scratch*.
2. Under **OAuth & Permissions**, add the following **User Token Scopes**:
   - `channels:history` — read messages from public channels
   - `groups:history` — read messages from private channels (if the target channel is private)
   - `channels:read`, `groups:read` — list channels so we can resolve `#attendance-and-tasks`
   - `users:read` — list users for the dropdown
   - `users:read.email` *(optional)* — useful when disambiguating users
3. Click **Install to Workspace** and approve. Copy the **User OAuth Token**
   (starts with `xoxp-`).

## 3. Set up Supabase (settings + auth)

1. Create a project at <https://supabase.com> (the free tier is enough).
2. In **Project Settings → API**, copy the **Project URL**, the **`anon` `public`
   key**, and the **`service_role` key** (keep the service role key secret — it
   bypasses row-level security).
3. Open the **SQL Editor**, paste the contents of [`supabase/setup.sql`](supabase/setup.sql),
   and run it. This creates the `app_settings` table used in place of the old
   `data/settings.json` file.
4. In **Authentication → Providers**, email/password auth is enabled by
   default — nothing else to configure. If you'd rather skip the "confirm
   your email" step during testing, you can turn off **Confirm email** under
   **Authentication → Settings**.

## 4. Configure environment

```bash
cp .env.local.example .env.local
```

Then edit `.env.local`:

```bash
SLACK_USER_TOKEN=xoxp-...        # your token
SLACK_CHANNEL=attendance-and-tasks
OPENAI_API_KEY=sk-...            # or ANTHROPIC_API_KEY / GEMINI_API_KEY / DEEPSEEK_API_KEY

NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...    # server-only, never exposed to the browser

SIGNUP_CODE=some-shared-secret   # required to create an account at /signup
```

Supported LLM providers and required env vars:

| Provider   | Env var             | Default base URL              | Suggested models                              |
| ---------- | ------------------- | ------------------------------ | --------------------------------------------- |
| OpenAI     | `OPENAI_API_KEY`    | api.openai.com                 | `gpt-4o`, `gpt-4o-mini`, `gpt-4.1`, `o4-mini` |
| Anthropic  | `ANTHROPIC_API_KEY` | api.anthropic.com              | `claude-sonnet-4-5-...`, `claude-3-5-sonnet`  |
| Gemini     | `GEMINI_API_KEY`    | generativelanguage.googleapis  | `gemini-2.5-pro`, `gemini-2.5-flash`          |
| DeepSeek   | `DEEPSEEK_API_KEY`  | api.deepseek.com               | `deepseek-chat`, `deepseek-reasoner`          |

You only need the LLM key(s) you plan to use — the Settings panel lets you
switch providers at runtime.

## 5. Install & run

```bash
npm install
npm run dev
```

Open <http://localhost:3000>, click **Sign up**, and use the `SIGNUP_CODE`
you set above to create your first account.

## 6. How to use

1. Sign in (or sign up with your invite code).
2. Pick a Slack user from the searchable dropdown on the left.
3. (Optional) Adjust the display name and job title used on the report.
4. Choose the reporting period (or click a preset like *Last 7 days*).
5. Click **Fetch messages** to preview what will be summarized.
6. Click **Generate report** — the LLM turns the messages into
   `This Week's Achievements` and `Next Week's Priorities`, then a DOCX is built.
7. Click **Download DOCX**.

## 7. Customizing the template

- The original template you shared is stored at `template.docx`.
- The version prepared for `docxtemplater` (with `{placeholders}`) lives at
  `templates/weekly-report.docx`.
- If you edit `template.docx`, regenerate the placeholder version with:

  ```bash
  python scripts/prepare_template.py
  ```

  (Requires `pip install python-docx`.)

## 8. Customizing the LLM behavior

Open **Settings** in the top-right of the app to:

- Switch between OpenAI / Anthropic / Gemini / DeepSeek
- Pick a specific model (with suggestions per provider)
- Adjust temperature
- Edit the system prompt (it must still ask the model to return JSON of the
  form `{"achievements": [...], "priorities": [...]}`)

Settings persist to the `app_settings` table in Supabase.

## 9. Deploying to Vercel (free / Hobby plan)

1. Push this repo to GitHub and import it in <https://vercel.com/new>.
2. In the project's **Settings → Environment Variables**, add every variable
   from your `.env.local` (Slack token, LLM key(s), the three Supabase
   variables, and `SIGNUP_CODE`). None of these should be committed to git.
3. Deploy. The `generate` API route is capped at `maxDuration = 60` — the
   Hobby plan's maximum — which is comfortable for a single LLM call + DOCX
   render.
4. Once it's live, visit `/signup` and create your account with the invite
   code. Every request to the app (pages and API routes alike) is gated by
   Supabase auth via `middleware.ts`, so nobody else can generate reports or
   burn your LLM budget without the code.

That's it — no headless browser, no local file writes, so there's nothing
Vercel-incompatible left in the runtime path.

## Project structure

```
middleware.ts                 # Supabase session refresh + auth gate for pages & API routes

src/
  app/
    page.tsx                  # main UI (protected)
    layout.tsx                # global styles + Montserrat font
    login/page.tsx            # sign-in
    signup/page.tsx           # sign-up (requires SIGNUP_CODE)
    api/
      users/route.ts          # GET  - list Slack users
      messages/route.ts       # POST - fetch user's messages in a range
      generate/route.ts       # POST - summarize + render DOCX
      settings/route.ts       # GET/PUT - persist app settings (Supabase)
      auth/signup/route.ts    # POST - verify invite code, create Supabase user
  components/
    AuthShell.tsx
    UserPicker.tsx
    DateRangePicker.tsx
    MessagePreview.tsx
    ReportPreview.tsx
    SettingsPanel.tsx
  lib/
    supabase/
      client.ts               # browser client (auth)
      server.ts                # cookie-aware server client (auth) + admin client (settings)
      middleware.ts            # session refresh / route gating logic
    slack.ts                  # Slack Web API wrapper
    llm.ts                    # OpenAI / Anthropic / Gemini / DeepSeek abstraction
    docx.ts                   # docxtemplater rendering
    settings.ts               # app_settings table persistence
    types.ts

templates/
  weekly-report.docx          # template with {placeholders} for docxtemplater

supabase/
  setup.sql                   # run once in the Supabase SQL editor

scripts/
  prepare_template.py         # rewrites template.docx into templates/weekly-report.docx
  smoke-test-docx.mjs         # local DOCX smoke test

template.docx                 # original template you provided (untouched)
```

## Troubleshooting

- **`Could not find a channel named #...`** — Your user token doesn't have access to that
  channel, or you need `groups:read` for private channels.
- **`No messages from X found`** — The date range or user is wrong, or the person didn't
  post in the channel that week. Use *Fetch messages* to sanity-check.
- **LLM returns malformed JSON** — Lower temperature (0.1–0.2) in Settings, or tighten
  the system prompt to reinforce "return ONLY the JSON object".
- **Sign-up says "Sign-up is not configured"** — `SIGNUP_CODE` isn't set in the
  environment the server is running in.
- **Settings don't seem to save** — Confirm `supabase/setup.sql` was run and
  `SUPABASE_SERVICE_ROLE_KEY` is set; check the server logs for the Supabase
  error message.
