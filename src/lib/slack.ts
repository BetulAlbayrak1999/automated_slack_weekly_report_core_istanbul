import { WebClient } from "@slack/web-api";
import type { SlackMessageSummary, SlackUserSummary } from "./types";

let cachedClient: WebClient | null = null;

export function getSlackClient(): WebClient {
  const raw = process.env.SLACK_USER_TOKEN;
  if (!raw) {
    throw new Error(
      "SLACK_USER_TOKEN is not set. Create .env.local from .env.local.example and add your xoxp-... token."
    );
  }
  // Trim stray spaces / surrounding quotes so a value like  ="xoxp-..."  still works.
  const token = raw.trim().replace(/^["']|["']$/g, "");
  if (!cachedClient) {
    cachedClient = new WebClient(token, {
      // Retry a bit more aggressively on flaky networks.
      retryConfig: { retries: 5, factor: 1.5, minTimeout: 500, maxTimeout: 5000 },
      timeout: 20_000,
    });
  }
  return cachedClient;
}

const NETWORK_ERROR_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ETIMEDOUT",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
]);

/**
 * Wrap any Slack call so we get an actionable error message when the machine
 * temporarily can't reach slack.com (VPN drop, DNS blip, offline, corp proxy, \u2026).
 */
export async function callSlack<T>(label: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const anyErr = err as { code?: string; message?: string; cause?: { code?: string } };
    const code = anyErr?.code || anyErr?.cause?.code;
    if (code && NETWORK_ERROR_CODES.has(code)) {
      throw new Error(
        `Can't reach slack.com (${code}) while calling ${label}. ` +
          `Check your internet / VPN, then try again. ` +
          `If you're behind a corporate proxy, set HTTPS_PROXY in .env.local.`
      );
    }
    if (anyErr?.message?.includes("invalid_auth")) {
      throw new Error(
        `Slack rejected the token (invalid_auth) while calling ${label}. ` +
          `Double-check SLACK_USER_TOKEN in .env.local.`
      );
    }
    if (anyErr?.message?.includes("missing_scope")) {
      throw new Error(
        `Slack token is missing a required scope for ${label}: ${anyErr.message}. ` +
          `Add the scope in your Slack App and reinstall it.`
      );
    }
    throw err;
  }
}

// ---------- Users ----------

const userNameCache = new Map<string, string>();

export async function listUsers(): Promise<SlackUserSummary[]> {
  const client = getSlackClient();
  const users: SlackUserSummary[] = [];
  let cursor: string | undefined;
  do {
    const res = await callSlack("users.list", () =>
      client.users.list({ cursor, limit: 200 })
    );
    for (const m of res.members ?? []) {
      if (!m.id) continue;
      users.push({
        id: m.id,
        name: m.name ?? "",
        realName: m.real_name ?? m.profile?.real_name ?? "",
        displayName:
          m.profile?.display_name?.trim() ||
          m.profile?.real_name ||
          m.name ||
          m.id,
        title: m.profile?.title ?? "",
        avatar: m.profile?.image_72 ?? m.profile?.image_48 ?? "",
        isBot: Boolean(m.is_bot),
        deleted: Boolean(m.deleted),
      });
      if (m.profile?.real_name) userNameCache.set(m.id, m.profile.real_name);
    }
    cursor = res.response_metadata?.next_cursor || undefined;
  } while (cursor);

  return users
    .filter((u) => !u.deleted && !u.isBot && u.id !== "USLACKBOT")
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export async function getUser(userId: string): Promise<SlackUserSummary | null> {
  const client = getSlackClient();
  const res = await callSlack("users.info", () => client.users.info({ user: userId }));
  const m = res.user;
  if (!m?.id) return null;
  return {
    id: m.id,
    name: m.name ?? "",
    realName: m.real_name ?? m.profile?.real_name ?? "",
    displayName:
      m.profile?.display_name?.trim() ||
      m.profile?.real_name ||
      m.name ||
      m.id,
    title: m.profile?.title ?? "",
    avatar: m.profile?.image_72 ?? m.profile?.image_48 ?? "",
    isBot: Boolean(m.is_bot),
    deleted: Boolean(m.deleted),
  };
}

// ---------- Channels ----------

// Resolving a channel name to an ID means paging through the whole workspace
// channel list, which is the single slowest Slack call we make. It almost
// never changes within a warm server instance, so cache it there.
const channelIdCache = new Map<string, string>();

export async function resolveChannelId(channelOrId: string): Promise<string> {
  // If already a Slack ID (C..., G..., D...), return as-is.
  if (/^[CGD][A-Z0-9]{6,}$/i.test(channelOrId)) {
    return channelOrId.toUpperCase();
  }
  const name = channelOrId.replace(/^#/, "").toLowerCase();
  const cached = channelIdCache.get(name);
  if (cached) return cached;

  const client = getSlackClient();
  let cursor: string | undefined;
  do {
    const res = await callSlack("conversations.list", () =>
      client.conversations.list({
        cursor,
        limit: 1000,
        exclude_archived: true,
        types: "public_channel,private_channel",
      })
    );
    for (const c of res.channels ?? []) {
      if (c.id && c.name) channelIdCache.set(c.name.toLowerCase(), c.id);
    }
    cursor = res.response_metadata?.next_cursor || undefined;
  } while (cursor);

  const resolved = channelIdCache.get(name);
  if (resolved) return resolved;
  throw new Error(
    `Could not find a channel named #${name}. Make sure the user token has access to it.`
  );
}

// ---------- Messages ----------

async function resolveUserName(userId: string | undefined): Promise<string> {
  if (!userId) return "unknown";
  if (userNameCache.has(userId)) return userNameCache.get(userId)!;
  try {
    const u = await getUser(userId);
    const name = u?.displayName || userId;
    userNameCache.set(userId, name);
    return name;
  } catch {
    return userId;
  }
}

/**
 * Fetch messages authored by `userId` in `channel` between `startIso` and `endIso`
 * (inclusive). Both filter server-side (via oldest/latest) and client-side (by user).
 */
export async function fetchUserMessages(params: {
  channel: string;
  userId: string;
  startIso: string; // ISO date-time
  endIso: string; // ISO date-time
  includeThreadReplies?: boolean;
}): Promise<SlackMessageSummary[]> {
  const { channel, userId, startIso, endIso, includeThreadReplies = true } = params;
  const client = getSlackClient();
  const channelId = await resolveChannelId(channel);

  const oldest = (new Date(startIso).getTime() / 1000).toString();
  const latest = (new Date(endIso).getTime() / 1000).toString();

  const out: SlackMessageSummary[] = [];
  let cursor: string | undefined;

  do {
    const res = await callSlack("conversations.history", () =>
      client.conversations.history({
        channel: channelId,
        oldest,
        latest,
        inclusive: true,
        limit: 200,
        cursor,
      })
    );
    for (const m of res.messages ?? []) {
      if (!m.ts) continue;
      if (m.user !== userId) continue;
      out.push({
        ts: m.ts,
        iso: new Date(Number(m.ts) * 1000).toISOString(),
        userId: m.user ?? "",
        userName: await resolveUserName(m.user),
        text: m.text ?? "",
        threadTs: m.thread_ts && m.reply_count ? m.thread_ts : undefined,
      });
    }
    cursor = res.response_metadata?.next_cursor || undefined;
  } while (cursor);

  // Thread replies are independent lookups, so fetch every message's thread
  // concurrently instead of one round-trip at a time - this is the biggest
  // lever on total request time for a person who posts in threads a lot.
  if (includeThreadReplies) {
    await Promise.all(
      out
        .filter((m) => m.threadTs)
        .map(async (m) => {
          try {
            const replies = await callSlack("conversations.replies", () =>
              client.conversations.replies({
                channel: channelId,
                ts: m.threadTs!,
                limit: 200,
              })
            );
            const threadReplies: SlackMessageSummary[] = [];
            for (const r of replies.messages ?? []) {
              if (!r.ts || r.ts === m.ts) continue;
              if (r.user !== userId) continue;
              threadReplies.push({
                ts: r.ts,
                iso: new Date(Number(r.ts) * 1000).toISOString(),
                userId: r.user ?? "",
                userName: await resolveUserName(r.user),
                text: r.text ?? "",
              });
            }
            m.threadReplies = threadReplies;
          } catch {
            // Ignore per-thread errors; they shouldn't block the run.
          }
        })
    );
  }
  for (const m of out) delete m.threadTs;

  return out.sort((a, b) => Number(a.ts) - Number(b.ts));
}
