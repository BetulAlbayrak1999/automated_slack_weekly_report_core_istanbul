// Tiny sanity check: send a fake week of check-ins to deepseek-v4-flash and print
// the parsed JSON. Run: node scripts/smoke-deepseek.mjs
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

const client = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY.trim(),
  baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
});

const messages = [
  "[2026-07-07 09:02] Checked in. Today: finish auth flow refactor, review Ali's PR #482.",
  "[2026-07-07 17:45] Checked out. Auth refactor merged, reviewed PR #482 with 3 comments.",
  "[2026-07-08 09:10] Checked in. Investigating billing bug BUG-1123.",
  "[2026-07-08 18:05] Checked out. Root-caused BUG-1123 to stale cache; wrote fix, added test.",
  "[2026-07-09 08:55] Checked in. Deploying billing fix, then RFC for notification pipeline.",
  "[2026-07-09 18:15] Checked out. Billing fix live in prod. RFC first draft done.",
  "[2026-07-10 09:15] Checked in. Pairing with Sara on onboarding UX. Tomorrow: analytics migration.",
  "[2026-07-10 17:30] Checked out. Onboarding wireframes updated. Plan next week: analytics migration, notification pipeline v2.",
].join("\n");

const system = `Return ONLY JSON of the form { "achievements": [...], "priorities": [...] } with 4-8 detailed bullets each.`;
const user = `Team member: Jane Doe (Software Engineer)
Period: 07/07/2026 to 10/07/2026
Messages:
${messages}
Respond with the JSON.`;

const res = await client.chat.completions.create({
  model: "deepseek-v4-flash",
  temperature: 0.2,
  max_tokens: 2048,
  response_format: { type: "json_object" },
  messages: [
    { role: "system", content: system },
    { role: "user", content: user },
  ],
});
const text = res.choices[0]?.message?.content || "";
console.log("--- raw ---");
console.log(text);
console.log("--- parsed ---");
console.log(JSON.stringify(JSON.parse(text), null, 2));
