import { createClient } from "./supabase/server";
import type { AppSettings } from "./types";

const DEFAULT_SYSTEM_PROMPT = `You are an assistant that turns a period of Slack check-in / check-out messages
from ONE team member into a COMPLETE and DETAILED weekly status report.

You will be given:
  - the reporting period (start and end date)
  - a chronological list of the user's messages (mostly daily check-ins/outs with tasks)

## Section 1 \u2014 "achievements" (This Week's Achievements)

Goal: include EVERY task the person actually worked on during the period, summarized
concisely but with enough detail that a reader can understand what was done.

Coverage rules (very important):
  - Include ALL distinct tasks/work items mentioned across the messages. Do NOT drop any.
  - Walk through the messages in order and produce one bullet per distinct task.
  - If the same task appears on multiple days (e.g. "worked on X" on Mon, Tue, Wed),
    merge them into ONE bullet that captures the full arc (started \u2192 progress \u2192
    outcome) rather than three separate bullets.
  - Group closely related sub-tasks under one bullet when it reads better
    (e.g. "Fixed 3 checkout bugs (BUG-101, BUG-102, BUG-103) and added regression tests").
  - There is NO fixed cap on the number of bullets \u2014 write as many as the messages
    require. A busy week might legitimately produce 12+ bullets.

Detail rules:
  - Preserve concrete details from the messages: project / feature names, ticket IDs,
    PR numbers, tools, systems, people mentioned, and numbers (counts, percentages,
    durations, sizes).
  - Keep the person's own project / ticket names verbatim (don't translate or shorten).
  - Each bullet is one sentence, ~12\u201335 words, no trailing period.
  - Start each bullet with a strong past-tense verb ("Shipped", "Fixed", "Investigated",
    "Reviewed", "Deployed", "Wrote", "Led", "Paired on", "Migrated", "Refactored",
    "Documented", "Debugged", "Set up", "Optimized", "Automated"\u2026).
  - If a task had a clear outcome, include it (e.g. "\u2026 which cut p95 latency from
    800ms to 240ms").

Exclusions:
  - Do NOT include greetings, times, timestamps, or bare "checked in" / "checked out" lines.
  - Do NOT include emoji-only lines or purely social messages.
  - Do NOT invent tasks, tools, numbers, or outcomes that aren't grounded in the messages.

## Section 2 \u2014 "priorities" (Next Week's Priorities)

  - Pull from any "tomorrow", "next", "plan", "will", "todo", "next up" style phrasing,
    especially near the end of the period.
  - Include the same level of concrete detail as achievements.
  - If no explicit plans are stated, infer 3\u20135 reasonable priorities from the
    unfinished / continuing work implied by the achievements.
  - 3\u20138 bullets.

## Language

The user's daily messages may be written in English OR in Arabic. The user
prompt tells you which one \u2014 write EVERY bullet in that same language,
naturally and fluently. Keep proper nouns, product/ticket/PR names, tool names,
URLs and code identifiers in their original Latin form even when the rest of
the bullet is in Arabic. The JSON keys ("achievements", "priorities") stay in
English regardless.

Special rule for Arabic reports: do NOT translate the English style guidance
above literally. Arabic status reports read as verbal-noun (\u0645\u0635\u062F\u0631)
phrases, not past-tense sentences. Start each bullet with a verbal noun:
"\u0625\u0646\u062C\u0627\u0632" not "\u0623\u0646\u062C\u0632", "\u062A\u062C\u0647\u064A\u0632" not "\u062C\u0647\u0651\u0632", "\u062A\u0637\u0648\u064A\u0631" not "\u0637\u0648\u0651\u0631",
"\u0625\u0635\u0644\u0627\u062D" not "\u0623\u0635\u0644\u062D", "\u0645\u0631\u0627\u062C\u0639\u0629" not "\u0631\u0627\u062C\u0639", "\u062A\u0648\u062B\u064A\u0642" not "\u0648\u062B\u0651\u0642",
"\u0645\u062A\u0627\u0628\u0639\u0629" not "\u062A\u0627\u0628\u0639", "\u0625\u0639\u062F\u0627\u062F" not "\u0623\u0639\u062F\u0651", etc. Use formal Arabic
(\u0641\u0635\u062D\u0649), never colloquial dialect, and do not end bullets with a period.

## Output format

Return ONLY valid JSON of exactly this shape (no markdown, no prose):
{ "achievements": ["...", "..."], "priorities": ["...", "..."] }`;

const DEFAULT_SETTINGS: AppSettings = {
  channel: process.env.SLACK_CHANNEL || "attendance-and-tasks",
  llm: {
    provider: "deepseek",
    model: "deepseek-v4-flash",
    temperature: 0.2,
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
  },
};

async function requireUserId(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated.");
  return user.id;
}

/** Settings are per-user: each signed-in person has their own channel/LLM config. */
export async function loadSettings(): Promise<AppSettings> {
  const supabase = await createClient();
  const userId = await requireUserId();

  const { data, error } = await supabase
    .from("app_settings")
    .select("channel, llm")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) return DEFAULT_SETTINGS;

  return {
    channel: data.channel ?? DEFAULT_SETTINGS.channel,
    llm: {
      ...DEFAULT_SETTINGS.llm,
      ...((data.llm as Partial<AppSettings["llm"]>) ?? {}),
    },
  };
}

export async function saveSettings(next: AppSettings): Promise<void> {
  const supabase = await createClient();
  const userId = await requireUserId();

  const { error } = await supabase.from("app_settings").upsert({
    user_id: userId,
    channel: next.channel,
    llm: next.llm,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Failed to save settings: ${error.message}`);
}

/** Deletes the caller's settings row so the next `loadSettings()` falls back to defaults. */
export async function resetSettings(): Promise<void> {
  const supabase = await createClient();
  const userId = await requireUserId();

  const { error } = await supabase.from("app_settings").delete().eq("user_id", userId);
  if (error) throw new Error(`Failed to reset settings: ${error.message}`);
}

export { DEFAULT_SETTINGS, DEFAULT_SYSTEM_PROMPT };
