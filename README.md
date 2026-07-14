# Slack Weekly Report Generator

A local Next.js web app that turns a team member's check-in/check-out messages
in your Slack `#attendance-and-tasks` channel into a polished weekly report
(**DOCX** + **PDF**) using your existing template.

## Features

- **User picker** populated from your Slack workspace (searchable by name / handle / title).
- **Date range picker** with quick presets (this week, last week, last 7 / 14 / 30 days).
- **Live message preview** so you can double-check what will be summarized.
- **Multi-provider LLM** support (OpenAI / Anthropic / Google Gemini / DeepSeek) with
  runtime switching from the Settings panel — API keys come from `.env.local`.
- **Template-faithful DOCX** rendered via `docxtemplater` from your original template
  (fonts, headings, and bullet styles preserved).
- **PDF export** rendered from the DOCX via `mammoth` + Puppeteer.
- **Persisted settings** (channel, LLM provider/model, temperature, system prompt) in
  `data/settings.json`.
- **Bilingual reports (English / Arabic)** \u2014 the report language is auto-detected
  from the daily Slack messages. Arabic reports get localized headings
  (\u062A\u0642\u0631\u064A\u0631 \u0623\u0633\u0628\u0648\u0639\u064A, \u0625\u0646\u062C\u0627\u0632\u0627\u062A \u0647\u0630\u0627 \u0627\u0644\u0623\u0633\u0628\u0648\u0639, \u2026),
  RTL layout in both the DOCX and PDF, and bullets written in Arabic by the LLM.

## 1. Prerequisites

- Node.js 20+ (tested with 24)
- A Slack user token (`xoxp-...`) with the scopes below
- An API key for at least one LLM provider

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

## 3. Configure environment

```bash
cp .env.local.example .env.local
```

Then edit `.env.local`:

```bash
SLACK_USER_TOKEN=xoxp-...        # your token
SLACK_CHANNEL=attendance-and-tasks
OPENAI_API_KEY=sk-...            # or ANTHROPIC_API_KEY / GEMINI_API_KEY / DEEPSEEK_API_KEY
```

Supported providers and required env vars:

| Provider   | Env var             | Default base URL              | Suggested models                              |
| ---------- | ------------------- | ----------------------------- | --------------------------------------------- |
| OpenAI     | `OPENAI_API_KEY`    | api.openai.com                | `gpt-4o`, `gpt-4o-mini`, `gpt-4.1`, `o4-mini` |
| Anthropic  | `ANTHROPIC_API_KEY` | api.anthropic.com             | `claude-sonnet-4-5-...`, `claude-3-5-sonnet`  |
| Gemini     | `GEMINI_API_KEY`    | generativelanguage.googleapis | `gemini-2.5-pro`, `gemini-2.5-flash`          |
| DeepSeek   | `DEEPSEEK_API_KEY`  | api.deepseek.com              | `deepseek-chat`, `deepseek-reasoner`          |

You only need the LLM key(s) you plan to use — the Settings panel lets you
switch providers at runtime.

## 4. Install & run

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

## 5. How to use

1. Pick a Slack user from the searchable dropdown on the left.
2. (Optional) Adjust the display name and job title used on the report.
3. Choose the reporting period (or click a preset like *Last 7 days*).
4. Click **Fetch messages** to preview what will be summarized.
5. Click **Generate report** — the LLM turns the messages into
   `This Week's Achievements` and `Next Week's Priorities`, then a DOCX + PDF are built.
6. Click **Download DOCX** or **Download PDF**.

## 6. Customizing the template

- The original template you shared is stored at `template.docx`.
- The version prepared for `docxtemplater` (with `{placeholders}`) lives at
  `templates/weekly-report.docx`.
- If you edit `template.docx`, regenerate the placeholder version with:

  ```bash
  python scripts/prepare_template.py
  ```

  (Requires `pip install python-docx`.)

## 7. Customizing the LLM behavior

Open **Settings** in the top-right of the app to:

- Switch between OpenAI / Anthropic / Gemini
- Pick a specific model (with suggestions per provider)
- Adjust temperature
- Edit the system prompt (it must still ask the model to return JSON of the
  form `{"achievements": [...], "priorities": [...]}`)

Settings persist to `data/settings.json`.

## Project structure

```
src/
  app/
    page.tsx                # main UI
    layout.tsx              # global styles + Montserrat font
    api/
      users/route.ts        # GET  - list Slack users
      messages/route.ts     # POST - fetch user's messages in a range
      generate/route.ts     # POST - summarize + render DOCX/PDF
      settings/route.ts     # GET/PUT - persist app settings
  components/
    UserPicker.tsx
    DateRangePicker.tsx
    MessagePreview.tsx
    ReportPreview.tsx
    SettingsPanel.tsx
  lib/
    slack.ts                # Slack Web API wrapper
    llm.ts                  # OpenAI / Anthropic / Gemini abstraction
    docx.ts                 # docxtemplater rendering
    pdf.ts                  # mammoth -> puppeteer PDF
    settings.ts             # data/settings.json persistence
    types.ts

templates/
  weekly-report.docx        # template with {placeholders} for docxtemplater

scripts/
  prepare_template.py       # rewrites template.docx into templates/weekly-report.docx
  smoke-test-docx.mjs       # local DOCX smoke test
  smoke-test-pdf.mjs        # local PDF smoke test

template.docx               # original template you provided (untouched)
```

## Troubleshooting

- **`Could not find a channel named #...`** — Your user token doesn't have access to that
  channel, or you need `groups:read` for private channels.
- **`No messages from X found`** — The date range or user is wrong, or the person didn't
  post in the channel that week. Use *Fetch messages* to sanity-check.
- **Puppeteer fails to launch on first run** — Puppeteer downloads its own Chromium.
  If the download was skipped, run `npx puppeteer browsers install chrome`.
- **LLM returns malformed JSON** — Lower temperature (0.1–0.2) in Settings, or tighten
  the system prompt to reinforce "return ONLY the JSON object".
