// Sanity-checks Slack connectivity end-to-end from this machine. Runs:
//   1. auth.test (validates token + shows the user info)
//   2. users.list (fetches first page)
//   3. resolves the SLACK_CHANNEL from .env.local
// Prints a friendly summary or a concrete error.

import { readFileSync } from "node:fs";
import path from "node:path";
import dns from "node:dns";
import { WebClient } from "@slack/web-api";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {}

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

const token = (process.env.SLACK_USER_TOKEN || "").trim().replace(/^["']|["']$/g, "");
if (!token) {
  console.error("SLACK_USER_TOKEN missing.");
  process.exit(1);
}

const client = new WebClient(token, {
  retryConfig: { retries: 5, factor: 1.5, minTimeout: 500, maxTimeout: 5000 },
  timeout: 20_000,
});

try {
  const auth = await client.auth.test();
  console.log("auth.test OK");
  console.log("  team:", auth.team);
  console.log("  user:", auth.user, "(", auth.user_id, ")");
  console.log("  url: ", auth.url);
} catch (err) {
  console.error("auth.test FAILED:", err?.data?.error || err?.code || err?.message);
  process.exit(2);
}

try {
  const users = await client.users.list({ limit: 5 });
  console.log("users.list OK -", (users.members || []).length, "members on first page");
} catch (err) {
  console.error(
    "users.list FAILED:",
    err?.data?.error || err?.code || err?.message
  );
  process.exit(3);
}

const channelName = (process.env.SLACK_CHANNEL || "attendance-and-tasks").replace(/^#/, "");
try {
  let found = null;
  let cursor;
  do {
    const res = await client.conversations.list({
      cursor,
      limit: 1000,
      exclude_archived: true,
      types: "public_channel,private_channel",
    });
    for (const c of res.channels || []) {
      if (c.name?.toLowerCase() === channelName.toLowerCase()) {
        found = c;
        break;
      }
    }
    cursor = res.response_metadata?.next_cursor || undefined;
    if (found) break;
  } while (cursor);
  if (found) {
    console.log(`channel #${channelName}: found (${found.id})`);
  } else {
    console.warn(`channel #${channelName}: NOT visible to this token`);
  }
} catch (err) {
  console.error(
    "conversations.list FAILED:",
    err?.data?.error || err?.code || err?.message
  );
  process.exit(4);
}

console.log("All good.");
