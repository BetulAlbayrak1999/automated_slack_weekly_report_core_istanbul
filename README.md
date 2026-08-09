# Slack Weekly Report Generator

A Next.js web app, deployable on Vercel's free (Hobby) tier, that turns a team
member's check-in/check-out messages in your Slack `#attendance-and-tasks`
channel into a polished weekly report (**DOCX**) using your existing template.
Branded for **Core Istanbul** and gated behind sign-in.

## Features

- **Public home page** (`/`) with Core Istanbul's visual identity and
  sign-in / sign-up entry points.
- **Sign-in / sign-up / forgot-password** (Supabase Auth, email + password).
  New accounts require an invite code set by the admin via an environment
  variable, so the app isn't open to the public.
- **1-hour sessions** — after signing in you're logged out and must sign in
  again after an hour, regardless of activity (see [Session lifetime](#session-lifetime)).
- **Per-user settings** — each signed-in person has their own Slack channel /
  LLM configuration, isolated by Supabase Row Level Security, with a
  **Reset to default** option.
- **User picker** populated from your Slack workspace (searchable by name / handle / title).
- **Date range picker** with quick presets (this week, last week, last 7 / 14 / 30 days).
- **Live message preview** so you can double-check what will be summarized.
- **Multi-provider LLM** support (OpenAI / Anthropic / Google Gemini / DeepSeek) with
  runtime switching from the Settings panel — API keys come from environment variables.
- **Template-faithful DOCX** rendered via `docxtemplater` from your original template
  (fonts, headings, and bullet styles preserved).
- **Bilingual reports (English / Arabic)** — the report language is auto-detected
  from the daily Slack messages. Arabic reports get localized headings
  (تقرير أسبوعي, إنجازات هذا الأسبوع, …) and bullets written in Arabic by the LLM.
- **Report generation in well under 30s** for a typical week (see
  [Performance](#performance)).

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
2. In **Project Settings → API**, copy the **Project URL** and the **`anon`
   `public` key**. This app never uses a service-role key — every request
   runs as the signed-in user, and Row Level Security enforces isolation.
3. Open the **SQL Editor**, paste the contents of [`supabase/setup.sql`](supabase/setup.sql),
   and run it. This creates the per-user `app_settings` table (one row per
   `auth.users` id) with owner-only RLS policies.
4. In **Authentication → Providers**, email/password auth is enabled by
   default — nothing else to configure. If you'd rather skip the "confirm
   your email" step during testing, you can turn off **Confirm email** under
   **Authentication → Settings**.
5. Supabase's **built-in email service is heavily rate-limited** (a
   handful of emails per hour) and is meant for testing only — it's what
   sends both the sign-up confirmation and the password-reset email. If
   `/forgot-password` says it sent a link but nothing arrives, this is almost
   always why (the app now surfaces the real `over_email_send_rate_limit`
   error instead of hiding it). For anything beyond a couple of test
   accounts, configure a custom SMTP provider under **Project Settings →
   Auth → SMTP Settings** (Resend, Postmark, SES, etc. all work).
6. In **Authentication → URL Configuration**, add your site URL (and
   `http://localhost:3000` for local dev) to **Redirect URLs** — the
   forgot-password flow redirects back to `/reset-password` on that origin.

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

SIGNUP_CODE=some-shared-secret   # required to create an account at /signup
```

Supported LLM providers and required env vars:

| Provider   | Env var             | Default base URL              | Suggested models                              |
| ---------- | ------------------- | ------------------------------ | --------------------------------------------- |
| OpenAI     | `OPENAI_API_KEY`    | api.openai.com                 | `gpt-4o`, `gpt-4o-mini`, `gpt-4.1`, `o4-mini` |
| Anthropic  | `ANTHROPIC_API_KEY` | api.anthropic.com              | `claude-sonnet-4-5-...`, `claude-3-5-sonnet`  |
| Gemini     | `GEMINI_API_KEY`    | generativelanguage.googleapis  | `gemini-2.5-pro`, `gemini-2.5-flash`          |
| DeepSeek   | `DEEPSEEK_API_KEY`  | api.deepseek.com               | `deepseek-v4-flash` (default), `deepseek-chat` |

You only need the LLM key(s) you plan to use — the Settings panel lets you
switch providers at runtime.

## 5. Install & run

```bash
npm install
npm run dev
```

Open <http://localhost:3000> — you'll land on the Core Istanbul home page.
Click **Sign up** and use the `SIGNUP_CODE` you set above to create your
first account.

## 6. How to use

1. From the home page, sign in (or sign up with your invite code).
2. In the app, pick a Slack user from the searchable dropdown on the left.
3. (Optional) Adjust the display name and job title used on the report.
4. Choose the reporting period (or click a preset like *Last 7 days*).
5. Click **Fetch messages** to preview what will be summarized.
6. Click **Generate report** — the LLM turns the messages into
   `This Week's Achievements` and `Next Week's Priorities`, then a DOCX is built.
7. Click **Download DOCX**.

## Session lifetime

Supabase's refresh token would normally keep a session alive indefinitely as
long as you keep using the app. This app overrides that with a hard 1-hour
session: `markSessionStarted()` (`src/lib/session.ts`) stamps a
`session_started_at` cookie with `Max-Age=3600` right after every successful
sign-in, sign-up, or password reset. `middleware.ts` treats an authenticated
Supabase session with no (or an expired) marker cookie as stale, signs it
out, and redirects to `/login?expired=1` — so you're always prompted to sign
in again after an hour, not just when the refresh token itself expires.

## Per-user settings

Each signed-in person gets their own row in `app_settings` (Slack channel,
LLM provider/model/temperature/system prompt), enforced by the RLS policies
in `supabase/setup.sql` (`auth.uid() = user_id` on every operation) — no
service-role key involved. **Settings → Reset to default** deletes your row so
the next load falls back to the built-in defaults.

## Performance

`/api/generate` targets well under 30 seconds:

- Slack's channel-name → ID lookup is cached in memory after the first
  request, and thread-reply lookups for a batch of messages run concurrently
  instead of one at a time.
- Fetching the Slack user profile and loading your settings run concurrently.
- The default provider (DeepSeek `deepseek-v4-flash`) explicitly disables its
  extended "thinking" mode (`thinking: { type: "disabled" }`) — empirically
  this cut a realistic report request from ~6s to ~1.5s, since the model's
  chain-of-thought reasoning adds latency without improving quality on a task
  this well-specified by the system prompt.
- Every LLM call is wrapped in a 25s timeout so a stuck provider fails fast
  with a clear error instead of riding out to Vercel's request limit.
- DOCX rendering is pure in-memory zip manipulation (the template is cached
  after the first read) — no headless browser, no disk writes per request.
- Server logs a `[generate] slack=…ms llm(provider)=…ms docx=…ms total=…ms`
  line per request so regressions are easy to spot.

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
- **Reset to default** to discard your customizations

The Settings panel scrolls independently of its Save/Reset/Cancel footer, so
a long system prompt never pushes the buttons off-screen.

## 9. Deploying to Vercel (free / Hobby plan)

1. Push this repo to GitHub and import it in <https://vercel.com/new>.
2. In the project's **Settings → Environment Variables**, add every variable
   from your `.env.local` (Slack token, LLM key(s), the two Supabase
   variables, and `SIGNUP_CODE`). None of these should be committed to git.
3. In Supabase, add your Vercel production URL to **Authentication → URL
   Configuration → Redirect URLs** (needed for the password-reset email link).
4. Deploy. The `generate` API route is capped at `maxDuration = 60` — the
   Hobby plan's maximum — which is generous headroom for a single LLM call +
   DOCX render that normally finishes in a few seconds (see
   [Performance](#performance)).
5. Once it's live, visit `/signup` and create your account with the invite
   code. Every request to the app (pages and API routes alike) is gated by
   Supabase auth via `middleware.ts`, so nobody else can generate reports or
   burn your LLM budget without the code.

That's it — no headless browser, no local file writes, so there's nothing
Vercel-incompatible left in the runtime path.

## Project structure

```
src/
  middleware.ts                # Supabase session refresh + auth gate + 1h session expiry
                                # (must live under src/ here, not the repo root, since app/ does too)
  app/
    page.tsx                  # public home page (Core Istanbul branding)
    layout.tsx                # global styles + fonts
    app/page.tsx               # the report tool itself (protected)
    login/page.tsx             # sign-in
    signup/page.tsx            # sign-up (requires SIGNUP_CODE)
    forgot-password/page.tsx   # request a reset email
    reset-password/page.tsx    # set a new password from the emailed link
    api/
      users/route.ts          # GET  - list Slack users
      messages/route.ts       # POST - fetch user's messages in a range
      generate/route.ts       # POST - summarize + render DOCX
      settings/route.ts       # GET/PUT/DELETE - per-user settings (Supabase)
      auth/signup/route.ts    # POST - verify invite code, create Supabase user
  components/
    AuthShell.tsx             # shared branded shell for the auth pages
    CoreLogo.tsx               # inlined Core Istanbul mark
    UserPicker.tsx
    DateRangePicker.tsx
    MessagePreview.tsx
    ReportPreview.tsx
    SettingsPanel.tsx
  lib/
    supabase/
      client.ts               # browser client (auth)
      server.ts                # cookie-aware, RLS-respecting server client
      middleware.ts            # session refresh / route gating / 1h expiry logic
    session.ts                 # client-side session_started_at cookie helper
    slack.ts                  # Slack Web API wrapper (with channel-id + reply caching)
    llm.ts                    # OpenAI / Anthropic / Gemini / DeepSeek abstraction
    docx.ts                   # docxtemplater rendering
    settings.ts               # per-user app_settings persistence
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
- **Settings don't seem to save** — Confirm `supabase/setup.sql` was run;
  check the server logs for the Supabase error message (usually an RLS
  policy mismatch if the SQL wasn't re-run after an update).
- **Signed out after exactly an hour** — Expected; see
  [Session lifetime](#session-lifetime).
- **Reset-password link says "expired or invalid"** — Reset links are
  single-use and time-limited. Make sure your Supabase project's Redirect
  URLs include the origin you're testing from (see step 6 in
  [Set up Supabase](#3-set-up-supabase-settings--auth)).
- **Never received the sign-up confirmation or password-reset email** —
  Almost certainly Supabase's default email rate limit (a handful of emails
  per hour). `/forgot-password` shows the real error when this happens
  instead of a silent fake "sent" message. Wait ~1 hour, or configure a
  custom SMTP provider (step 5 above) to lift the limit.
