// Verifies the DeepSeek API key + prints the list of available model IDs so we know
// which value to put in Settings > Model. Run:  node scripts/check-deepseek.mjs
import { readFileSync } from "node:fs";
import path from "node:path";

function loadEnv() {
  const envPath = path.join(process.cwd(), ".env.local");
  const txt = readFileSync(envPath, "utf8");
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const [, k, rawV] = m;
    if (line.trim().startsWith("#")) continue;
    const v = rawV.trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnv();

const key = (process.env.DEEPSEEK_API_KEY || "").trim();
if (!key) {
  console.error("DEEPSEEK_API_KEY missing.");
  process.exit(1);
}

const base = (process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").trim();

const res = await fetch(`${base}/models`, {
  headers: { Authorization: `Bearer ${key}` },
});
if (!res.ok) {
  console.error("HTTP", res.status, await res.text());
  process.exit(1);
}
const json = await res.json();
console.log("Available DeepSeek models:");
for (const m of json.data || []) {
  console.log(`  - ${m.id}`);
}
