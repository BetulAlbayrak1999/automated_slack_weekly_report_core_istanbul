// End-to-end generator you can run from the CLI. Uses the same lib code as the
// Next.js API route: fetches your Slack messages, summarizes with DeepSeek, and
// writes reports/<user>_<start>-<end>.docx.
//
// Usage:
//   node scripts/generate-report.mjs --user <slack-user-id-or-name> \
//        [--start YYYY-MM-DD] [--end YYYY-MM-DD] \
//        [--channel attendance-and-tasks] \
//        [--model deepseek-v4-flash]
//
// If --start / --end are omitted, defaults to the last 7 days.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Load .env.local so this script works standalone (Next.js does this itself).
function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  const txt = readFileSync(envPath, "utf8");
  for (const line of txt.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const [, k, rawV] = m;
    const v = rawV.trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}
loadEnvLocal();

// ---- CLI args ----
const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split(/\s+--/)
    .filter(Boolean)
    .map((s) => s.replace(/^--/, ""))
    .map((s) => {
      const i = s.indexOf(" ");
      if (i === -1) return [s.trim(), "true"];
      return [s.slice(0, i).trim(), s.slice(i + 1).trim()];
    })
);

if (!args.user) {
  console.error(
    "Missing --user. Pass a Slack user ID (U0123...) or display name to look up."
  );
  process.exit(1);
}

// ---- Date range (default = last 7 days) ----
function isoDate(d) {
  return d.toISOString().slice(0, 10);
}
const today = new Date();
const startDate = args.start || isoDate(new Date(today.getTime() - 6 * 86400000));
const endDate = args.end || isoDate(today);
const startIso = new Date(`${startDate}T00:00:00`).toISOString();
const endIso = new Date(`${endDate}T23:59:59.999`).toISOString();

// We import the library modules via file:// URLs after transpiling? No — the lib
// modules are TS. Simpler: re-implement the tiny orchestration here using the
// npm dependencies directly so we don't need ts-node.
const [{ WebClient }, { default: Docxtemplater }, { default: PizZip }] =
  await Promise.all([
    import("@slack/web-api"),
    import("docxtemplater"),
    import("pizzip"),
  ]);
const { default: OpenAI } = await import("openai");

// ---- Slack ----
const slack = new WebClient(process.env.SLACK_USER_TOKEN);

async function resolveUserId(nameOrId) {
  if (/^U[A-Z0-9]{6,}$/.test(nameOrId)) return nameOrId;
  const q = nameOrId.toLowerCase();
  let cursor;
  do {
    const res = await slack.users.list({ cursor, limit: 200 });
    for (const u of res.members || []) {
      const cands = [
        u.name,
        u.real_name,
        u.profile?.real_name,
        u.profile?.display_name,
      ]
        .filter(Boolean)
        .map((x) => x.toLowerCase());
      if (cands.some((c) => c === q || c.includes(q))) return u.id;
    }
    cursor = res.response_metadata?.next_cursor || undefined;
  } while (cursor);
  throw new Error(`User "${nameOrId}" not found.`);
}

async function resolveChannelId(nameOrId) {
  if (/^[CGD][A-Z0-9]{6,}$/i.test(nameOrId)) return nameOrId.toUpperCase();
  const name = nameOrId.replace(/^#/, "").toLowerCase();
  let cursor;
  do {
    const res = await slack.conversations.list({
      cursor,
      limit: 1000,
      exclude_archived: true,
      types: "public_channel,private_channel",
    });
    for (const c of res.channels || []) {
      if (c.name?.toLowerCase() === name) return c.id;
    }
    cursor = res.response_metadata?.next_cursor || undefined;
  } while (cursor);
  throw new Error(`Channel #${name} not found.`);
}

async function fetchMessages(channelId, userId) {
  const out = [];
  const oldest = (new Date(startIso).getTime() / 1000).toString();
  const latest = (new Date(endIso).getTime() / 1000).toString();
  let cursor;
  do {
    const res = await slack.conversations.history({
      channel: channelId,
      oldest,
      latest,
      inclusive: true,
      limit: 200,
      cursor,
    });
    for (const m of res.messages || []) {
      if (m.user !== userId) continue;
      out.push({
        ts: m.ts,
        iso: new Date(Number(m.ts) * 1000).toISOString(),
        text: m.text || "",
      });
    }
    cursor = res.response_metadata?.next_cursor || undefined;
  } while (cursor);
  return out.sort((a, b) => Number(a.ts) - Number(b.ts));
}

// ---- DeepSeek summarization ----
const DEFAULT_SYSTEM_PROMPT = `You are an assistant that turns a week's worth of Slack check-in / check-out messages
from ONE team member into a DETAILED weekly status report.

Extract two lists:
  1. "achievements": what the person actually accomplished during this period.
     - Preserve concrete details: project / feature names, ticket IDs, tools, numbers.
     - Merge duplicates across days but keep the richest wording.
     - Do NOT include greetings, times, plain "checked in" / "checked out", or emoji-only lines.
     - Focus on real work (features shipped, bugs fixed, meetings, docs, reviews, deployments).
  2. "priorities": what the person plans to do next week.
     - Pull from "tomorrow", "next", "plan", "will", "todo" style phrasing.
     - If none stated, infer 3-5 reasonable priorities from unfinished work.

Return ONLY JSON: { "achievements": ["..."], "priorities": ["..."] }
Rules: 4-10 bullets per list, 12-30 words each, strong verbs, no invention.`;

async function summarize({ fullName, jobTitle, messages, model }) {
  const deepseek = new OpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY.trim(),
    baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
  });
  const body = messages
    .map((m) => `[${m.iso}] ${m.text.replace(/\s+/g, " ").trim()}`)
    .join("\n");
  const userPrompt = `Team member: ${fullName} (${jobTitle || "Team member"})
Reporting period: ${startDate} to ${endDate}

Below are their Slack messages from the #${args.channel || "attendance-and-tasks"} channel in chronological order.

${body}

Respond with the JSON object described in the system prompt.`;

  const res = await deepseek.chat.completions.create({
    model,
    temperature: 0.2,
    max_tokens: 4096,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: DEFAULT_SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
  });
  const text = res.choices[0]?.message?.content || "";
  const match = text.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(match ? match[0] : text);
  return {
    achievements: (parsed.achievements || []).map(String),
    priorities: (parsed.priorities || []).map(String),
  };
}

// ---- DOCX rendering ----
function fmt(d) {
  const dt = new Date(d);
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yy = dt.getFullYear();
  return `${dd}/${mm}/${yy}`;
}

function renderDocx(payload) {
  const templatePath = path.join(process.cwd(), "templates", "weekly-report.docx");
  const zip = new PizZip(readFileSync(templatePath));
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: "{", end: "}" },
  });
  doc.render(payload);
  return doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" });
}

// ---- Main ----
async function main() {
  const userId = await resolveUserId(args.user);
  const userInfo = (await slack.users.info({ user: userId })).user;
  const fullName =
    args.name || userInfo.profile?.real_name || userInfo.real_name || userInfo.name;
  const jobTitle = args.title || userInfo.profile?.title || "";

  console.log(`User: ${fullName} (${userId})`);
  console.log(`Period: ${startDate} -> ${endDate}`);

  const channelName = args.channel || process.env.SLACK_CHANNEL || "attendance-and-tasks";
  const channelId = await resolveChannelId(channelName);
  console.log(`Channel: #${channelName} (${channelId})`);

  const messages = await fetchMessages(channelId, userId);
  console.log(`Messages found: ${messages.length}`);
  if (!messages.length) {
    console.error("No messages in that range. Aborting.");
    process.exit(2);
  }

  const model = args.model || "deepseek-v4-flash";
  console.log(`Summarizing with DeepSeek (${model})...`);
  const sections = await summarize({ fullName, jobTitle, messages, model });
  console.log(`  achievements: ${sections.achievements.length}`);
  console.log(`  priorities:   ${sections.priorities.length}`);

  const payload = {
    date: fmt(new Date()),
    startDate: fmt(startDate),
    endDate: fmt(endDate),
    fullName,
    jobTitle: jobTitle || "\u2013",
    achievements: sections.achievements,
    priorities: sections.priorities,
  };

  const docxBuffer = renderDocx(payload);

  const safe = fullName.replace(/[^a-z0-9]+/gi, "-").replace(/(^-|-$)/g, "");
  const stamp = `${startDate.replace(/-/g, "")}-${endDate.replace(/-/g, "")}`;
  mkdirSync("reports", { recursive: true });
  const docxPath = path.join("reports", `weekly-report_${safe}_${stamp}.docx`);
  writeFileSync(docxPath, docxBuffer);

  console.log("");
  console.log("Generated:");
  console.log("  " + path.resolve(docxPath));
}

main().catch((err) => {
  console.error(err?.stack || err);
  process.exit(1);
});

// Ensure pathToFileURL is treated as used (silence linters).
void pathToFileURL;
