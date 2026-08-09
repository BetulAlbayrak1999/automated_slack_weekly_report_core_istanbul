import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenerativeAI } from "@google/generative-ai";
import OpenAI from "openai";
import { getLanguageName, type ReportLanguage } from "./language";
import type { LlmSettings, SlackMessageSummary } from "./types";

export interface GeneratedReportSections {
  achievements: string[];
  priorities: string[];
}

const USER_PROMPT_HEADER = (params: {
  fullName: string;
  jobTitle: string;
  startDate: string;
  endDate: string;
  language: ReportLanguage;
}) =>
  `Team member: ${params.fullName} (${params.jobTitle || "Team member"})
Reporting period: ${params.startDate} to ${params.endDate}
Report language: ${getLanguageName(params.language)} (${params.language})

Below are their Slack messages from the #attendance-and-tasks channel during this period,
in chronological order. Each line is prefixed with an ISO timestamp.
`;

/**
 * Extra instruction appended to the system prompt so the model matches the
 * language of the input daily reports.  We do this here (rather than only in
 * the default system prompt) so a user's custom prompt in Settings still
 * benefits from bilingual behavior.
 */
function languageInstruction(language: ReportLanguage): string {
  if (language === "ar") {
    // We deliberately override the default English-style guidance ("start with
    // a strong past-tense verb ...") because it produces awkward literal Arabic
    // ("\u0623\u0646\u062C\u0632", "\u062C\u0647\u0651\u0632", ...). Native Arabic
    // status reports read as verbal-noun (\u0645\u0635\u062F\u0631) phrases:
    // "\u0625\u0646\u062C\u0627\u0632...", "\u062A\u062C\u0647\u064A\u0632...",
    // "\u062A\u0637\u0648\u064A\u0631...", not full past-tense sentences.
    return `\n\nLanguage requirement (Arabic report):

The user's daily Slack messages are written in Arabic, so write EVERY bullet
in "achievements" and "priorities" in fluent, formal, professional Modern
Standard Arabic (\u0627\u0644\u0641\u0635\u062D\u0649). Ignore any earlier
instruction to start bullets with an English past-tense verb.

CRITICAL style rules for Arabic bullets:
  1. Start each bullet with a VERBAL NOUN (\u0645\u0635\u062F\u0631) that names the
     work, NOT with a past-tense verb in third person (\u0641\u0639\u0644 \u0645\u0627\u0636\u064D).
       \u2705 "\u0625\u0646\u062C\u0627\u0632 ..."       \u274C "\u0623\u0646\u062C\u0632 ..."
       \u2705 "\u062A\u062C\u0647\u064A\u0632 ..."     \u274C "\u062C\u0647\u0651\u0632 ..."
       \u2705 "\u062A\u0637\u0648\u064A\u0631 ..."     \u274C "\u0637\u0648\u0651\u0631 ..."
       \u2705 "\u0625\u0635\u0644\u0627\u062D ..."    \u274C "\u0623\u0635\u0644\u062D ..."
       \u2705 "\u0645\u0631\u0627\u062C\u0639\u0629 ..."     \u274C "\u0631\u0627\u062C\u0639 ..."
       \u2705 "\u0625\u0639\u062F\u0627\u062F ..."    \u274C "\u0623\u0639\u062F\u0651 ..."
       \u2705 "\u0645\u062A\u0627\u0628\u0639\u0629 ..."     \u274C "\u062A\u0627\u0628\u0639 ..."
       \u2705 "\u062A\u0648\u062B\u064A\u0642 ..."     \u274C "\u0648\u062B\u0651\u0642 ..."
       \u2705 "\u062A\u062D\u0644\u064A\u0644 ..."     \u274C "\u062D\u0644\u0651\u0644 ..."
       \u2705 "\u0646\u0634\u0631 / \u062A\u0637\u0628\u064A\u0642 / \u062A\u062D\u0633\u064A\u0646 / \u062A\u0646\u0641\u064A\u0630 / \u062F\u0631\u0627\u0633\u0629 / \u062A\u0635\u0645\u064A\u0645 / \u062A\u0637\u0648\u064A\u0631 ..."
  2. For "\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0627\u0644\u0642\u0627\u062F\u0645" (priorities) also use verbal nouns
     ("\u0627\u0633\u062A\u0643\u0645\u0627\u0644 ...", "\u0627\u0644\u0627\u0646\u062A\u0647\u0627\u0621 \u0645\u0646 ..."), NOT future-tense
     verbs ("\u0633\u064A\u0642\u0648\u0645 ..."/"\u0633\u064A\u0646\u0641\u0651\u0630 ...").
  3. Each bullet is a concise nominal phrase; do NOT end with a period. Do NOT
     write full sentences in the past tense.
  4. Use professional workplace Arabic. Do NOT translate literally from English;
     rephrase so the sentence reads naturally to a native Arabic speaker. Avoid
     colloquial dialect (\u0639\u0627\u0645\u064A\u0629).
  5. Keep proper nouns, product / project names, ticket IDs (JIRA-123),
     PR numbers, tool names, URLs and code identifiers in their original Latin
     form. Do NOT transliterate them into Arabic letters.
  6. Numbers may be written with Arabic-Indic digits (\u0661\u0662\u0663) or
     ASCII digits (123) \u2014 match whatever the user used in their messages.
  7. Never mix English sentences into the bullet text; only Latin technical
     tokens (as in rule 5) are allowed inside an Arabic bullet.

Return the JSON keys "achievements" and "priorities" exactly as-is in English
\u2014 only the bullet strings themselves are Arabic.`;
  }
  return `\n\nLanguage requirement: The user's daily Slack messages are written in English.
Write every bullet in clear, professional English.`;
}

function serializeMessages(messages: SlackMessageSummary[]): string {
  return messages
    .map((m) => {
      const base = `[${m.iso}] ${m.text.replace(/\s+/g, " ").trim()}`;
      if (!m.threadReplies?.length) return base;
      const replies = m.threadReplies
        .map((r) => `    \u21b3 [${r.iso}] ${r.text.replace(/\s+/g, " ").trim()}`)
        .join("\n");
      return `${base}\n${replies}`;
    })
    .join("\n");
}

function parseJsonReport(raw: string): GeneratedReportSections {
  // Strip common markdown code fences.
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  // Grab the first {...} block just in case the model added surrounding prose.
  const match = cleaned.match(/\{[\s\S]*\}/);
  const jsonStr = match ? match[0] : cleaned;

  let parsed: Partial<GeneratedReportSections>;
  try {
    parsed = JSON.parse(jsonStr);
  } catch (err) {
    const preview = jsonStr.length > 200 ? `${jsonStr.slice(0, 200)}…` : jsonStr;
    throw new Error(
      `LLM response was not valid JSON (possibly truncated - try a higher max_tokens or a shorter date range): ${
        err instanceof Error ? err.message : String(err)
      }. Response started with: ${preview}`
    );
  }
  const achievements = Array.isArray(parsed.achievements)
    ? parsed.achievements.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim())
    : [];
  const priorities = Array.isArray(parsed.priorities)
    ? parsed.priorities.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim())
    : [];

  if (!achievements.length && !priorities.length) {
    throw new Error("LLM response did not contain any achievements or priorities.");
  }
  return { achievements, priorities };
}

const LLM_TIMEOUT_MS = 25_000;

/**
 * Fails fast instead of silently riding out to Vercel's `maxDuration`. A
 * provider that hangs shouldn't turn a ~5s-normally request into a 60s
 * platform-level timeout with a useless error message.
 */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} took longer than ${ms / 1000}s and was aborted.`)),
      ms
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function generateReportSections(params: {
  settings: LlmSettings;
  fullName: string;
  jobTitle: string;
  startDate: string;
  endDate: string;
  messages: SlackMessageSummary[];
  language: ReportLanguage;
}): Promise<GeneratedReportSections> {
  const { settings, messages, language } = params;
  const header = USER_PROMPT_HEADER(params);
  const body = serializeMessages(messages);
  const userPrompt = `${header}\n${body}\n\nRespond with the JSON object described in the system prompt.`;

  const raw = await withTimeout(
    callLlm({
      settings,
      system: settings.systemPrompt + languageInstruction(language),
      user: userPrompt,
    }),
    LLM_TIMEOUT_MS,
    `${settings.provider} request`
  );
  return parseJsonReport(raw);
}

async function callLlm(args: {
  settings: LlmSettings;
  system: string;
  user: string;
}): Promise<string> {
  const { settings, system, user } = args;
  switch (settings.provider) {
    case "openai":
      return callOpenAi({ settings, system, user });
    case "anthropic":
      return callAnthropic({ settings, system, user });
    case "gemini":
      return callGemini({ settings, system, user });
    case "deepseek":
      return callDeepSeek({ settings, system, user });
    default:
      throw new Error(`Unknown LLM provider: ${settings.provider}`);
  }
}

async function callOpenAi(args: {
  settings: LlmSettings;
  system: string;
  user: string;
}): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set in .env.local.");
  const client = new OpenAI({ apiKey });

  const res = await client.chat.completions.create({
    model: args.settings.model,
    temperature: args.settings.temperature,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: args.system },
      { role: "user", content: args.user },
    ],
  });

  const text = res.choices[0]?.message?.content ?? "";
  if (!text) throw new Error("OpenAI returned an empty response.");
  return text;
}

async function callAnthropic(args: {
  settings: LlmSettings;
  system: string;
  user: string;
}): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set in .env.local.");
  const client = new Anthropic({ apiKey });

  const res = await client.messages.create({
    model: args.settings.model,
    // A busy week can legitimately produce 12+ detailed achievement bullets
    // per the system prompt - too low a ceiling truncates the JSON mid-string.
    max_tokens: 4096,
    temperature: args.settings.temperature,
    system: args.system,
    messages: [{ role: "user", content: args.user }],
  });

  const text = res.content
    .map((c) => (c.type === "text" ? c.text : ""))
    .join("\n")
    .trim();
  if (!text) throw new Error("Anthropic returned an empty response.");
  return text;
}

async function callDeepSeek(args: {
  settings: LlmSettings;
  system: string;
  user: string;
}): Promise<string> {
  const raw = process.env.DEEPSEEK_API_KEY;
  if (!raw) throw new Error("DEEPSEEK_API_KEY is not set in .env.local.");
  // Tolerate stray spaces / surrounding quotes in the .env value.
  const apiKey = raw.trim().replace(/^["']|["']$/g, "");
  // DeepSeek exposes an OpenAI-compatible endpoint, so we can reuse the SDK.
  const client = new OpenAI({
    apiKey,
    baseURL: (
      process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com"
    ).trim(),
  });

  const res = await client.chat.completions.create({
    model: args.settings.model,
    temperature: args.settings.temperature,
    // A busy week can legitimately produce 12+ detailed achievement bullets
    // per the system prompt (we've seen 30+ for a very active week) - too low
    // a ceiling truncates the JSON mid-string instead of finishing cleanly.
    // Disabling thinking mode (below) means this budget is spent almost
    // entirely on the actual answer, not reasoning, so it isn't a latency
    // concern the way raising it would be with thinking enabled.
    max_tokens: 8000,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: args.system },
      { role: "user", content: args.user },
    ],
    // DeepSeek V4 models run extended "thinking" by default (high effort),
    // which we measured adding several extra seconds of reasoning-token
    // latency for no quality benefit on this task - the system prompt above
    // already spells out the extraction rules explicitly, so there's nothing
    // for chain-of-thought to add. Disabling it is the single biggest lever
    // on report generation time. Older `deepseek-chat` / `deepseek-reasoner`
    // aliases ignore this field harmlessly.
    thinking: { type: "disabled" },
  } as OpenAI.Chat.ChatCompletionCreateParamsNonStreaming & {
    thinking: { type: "disabled" };
  });

  const text = res.choices[0]?.message?.content ?? "";
  if (!text) throw new Error("DeepSeek returned an empty response.");
  return text;
}

async function callGemini(args: {
  settings: LlmSettings;
  system: string;
  user: string;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in .env.local.");
  const client = new GoogleGenerativeAI(apiKey);
  const model = client.getGenerativeModel({
    model: args.settings.model,
    systemInstruction: args.system,
    generationConfig: {
      temperature: args.settings.temperature,
      responseMimeType: "application/json",
    },
  });
  const res = await model.generateContent(args.user);
  const text = res.response.text();
  if (!text) throw new Error("Gemini returned an empty response.");
  return text;
}
