// Exercises the new "cover ALL tasks" prompt on a realistic 5-day check-in log
// and prints the achievements/priorities so we can eyeball coverage & detail.
import { readFileSync } from "node:fs";
import path from "node:path";
import OpenAI from "openai";

function loadEnv() {
  const txt = readFileSync(path.join(process.cwd(), ".env.local"), "utf8");
  for (const line of txt.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const v = m[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
}
loadEnv();

const SYSTEM = readFileSync(
  path.join(process.cwd(), "src", "lib", "settings.ts"),
  "utf8"
)
  .split("const DEFAULT_SYSTEM_PROMPT = `")[1]
  .split("`;")[0]
  // decode the unicode escapes we wrote for portability
  .replace(/\\u2014/g, "\u2014")
  .replace(/\\u2013/g, "\u2013")
  .replace(/\\u2019/g, "\u2019")
  .replace(/\\u2026/g, "\u2026")
  .replace(/\\u201c/g, "\u201c")
  .replace(/\\u201d/g, "\u201d")
  .replace(/\\u2192/g, "\u2192")
  .replace(/\\u00b7/g, "\u00b7")
  .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

const messages = `
[2026-07-07 09:05] Check-in. Today: finish auth refactor (AUTH-482), start Stripe webhook migration (PAY-201), review Ali's PR #612.
[2026-07-07 12:30] Auth refactor merged. Started Stripe webhook migration - mapped old \u2192 new event names.
[2026-07-07 17:50] Check-out. Reviewed PR #612 (5 comments). Stripe migration ~30% done. Tomorrow: continue PAY-201.
[2026-07-08 09:12] Check-in. Continuing Stripe migration + investigating flaky test in checkout suite.
[2026-07-08 16:40] Flaky test root-caused: race condition in mock server. Wrote fix and added retry util.
[2026-07-08 18:20] Check-out. Stripe migration ~70% done. Flaky test fixed and green in CI x50 runs.
[2026-07-09 08:58] Check-in. Finishing Stripe migration + Sara asked me to pair on onboarding UX.
[2026-07-09 14:15] Stripe migration deployed to staging. Paired with Sara 2h on onboarding step 3 accessibility.
[2026-07-09 18:00] Check-out. Onboarding: fixed contrast on 4 CTAs, added aria-labels to 6 inputs. Tomorrow: prod deploy of PAY-201.
[2026-07-10 09:03] Check-in. Deploying Stripe migration to prod, then working on incident IR-88 postmortem.
[2026-07-10 13:20] PAY-201 live in prod. Monitoring dashboards for 30 min - all clean.
[2026-07-10 17:45] Check-out. IR-88 postmortem draft written (5 pages). Also reviewed Bilal's PR #619. Plans: incident IR-88 review meeting Monday, kick off notification service RFC.
[2026-07-11 09:10] Check-in. Half day today. Wrapping up IR-88 postmortem edits + prepping RFC outline.
[2026-07-11 13:30] Check-out. Postmortem finalized and shared with team. RFC outline drafted with 4 sections. Next week: IR-88 review, RFC first draft, start notification service prototype.
`.trim();

const user = `Team member: Jane Doe (Senior Software Engineer)
Reporting period: 07/07/2026 to 11/07/2026

Below are their Slack messages from the #attendance-and-tasks channel in chronological order.

${messages}

Respond with the JSON object described in the system prompt.`;

const client = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY.trim(),
  baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
});

const res = await client.chat.completions.create({
  model: "deepseek-v4-flash",
  temperature: 0.2,
  max_tokens: 8000,
  response_format: { type: "json_object" },
  messages: [
    { role: "system", content: SYSTEM },
    { role: "user", content: user },
  ],
});

const parsed = JSON.parse(res.choices[0].message.content);
console.log("=== ACHIEVEMENTS (" + parsed.achievements.length + ") ===");
parsed.achievements.forEach((a, i) =>
  console.log(`  ${String(i + 1).padStart(2, " ")}. ${a}`)
);
console.log("\n=== PRIORITIES (" + parsed.priorities.length + ") ===");
parsed.priorities.forEach((p, i) =>
  console.log(`  ${String(i + 1).padStart(2, " ")}. ${p}`)
);
