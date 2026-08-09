import { NextResponse } from "next/server";
import { format } from "date-fns";
import { renderReportDocx } from "@/lib/docx";
import {
  detectReportLanguage,
  type ReportLanguage,
} from "@/lib/language";
import { generateReportSections } from "@/lib/llm";
import { loadSettings } from "@/lib/settings";
import { fetchUserMessages, getUser } from "@/lib/slack";
import type { LlmSettings } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Hobby-plan-safe ceiling (Vercel caps Hobby functions at 60s). DOCX-only
// generation is just one LLM call + an in-memory zip rewrite, so this is
// generous headroom rather than an expected duration.
export const maxDuration = 60;

interface GenerateRequestBody {
  userId: string;
  startIso: string;
  endIso: string;
  channel?: string;
  fullName?: string;
  jobTitle?: string;
  llm?: Partial<LlmSettings>;
  /**
   * Optional override for the detected report language.  When omitted we
   * auto-detect from the Slack messages ("en" or "ar").
   */
  language?: ReportLanguage;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as GenerateRequestBody;
    if (!body.userId || !body.startIso || !body.endIso) {
      return NextResponse.json(
        { error: "userId, startIso, endIso are required." },
        { status: 400 }
      );
    }

    const t0 = Date.now();

    // Settings (Supabase) and the Slack user profile don't depend on each
    // other, so fetch them concurrently rather than one after the other.
    const [settings, user] = await Promise.all([loadSettings(), getUser(body.userId)]);
    if (!user) {
      return NextResponse.json({ error: "Slack user not found." }, { status: 404 });
    }

    const channel = body.channel || settings.channel;
    const llmSettings: LlmSettings = { ...settings.llm, ...(body.llm ?? {}) };

    const messages = await fetchUserMessages({
      channel,
      userId: body.userId,
      startIso: body.startIso,
      endIso: body.endIso,
    });
    const tMessages = Date.now();

    if (!messages.length) {
      return NextResponse.json(
        {
          error: `No messages from ${user.displayName} found in #${channel} between ${body.startIso} and ${body.endIso}.`,
        },
        { status: 404 }
      );
    }

    const fullName = body.fullName?.trim() || user.realName || user.displayName;
    const jobTitle = body.jobTitle?.trim() || user.title || "";

    const startDate = format(new Date(body.startIso), "dd/MM/yyyy");
    const endDate = format(new Date(body.endIso), "dd/MM/yyyy");
    const date = format(new Date(), "dd/MM/yyyy");

    const language: ReportLanguage =
      body.language ?? detectReportLanguage(messages);

    const sections = await generateReportSections({
      settings: llmSettings,
      fullName,
      jobTitle,
      startDate,
      endDate,
      messages,
      language,
    });
    const tLlm = Date.now();

    const reportPayload = {
      fullName,
      jobTitle,
      date,
      startDate,
      endDate,
      achievements: sections.achievements,
      priorities: sections.priorities,
      language,
    };

    const docxBuffer = await renderReportDocx(reportPayload);

    console.log(
      `[generate] slack=${tMessages - t0}ms llm(${llmSettings.provider})=${tLlm - tMessages}ms docx=${Date.now() - tLlm}ms total=${Date.now() - t0}ms messages=${messages.length}`
    );

    return NextResponse.json({
      user: { id: user.id, fullName, jobTitle },
      channel,
      period: { startDate, endDate, date },
      messagesCount: messages.length,
      language,
      sections,
      files: {
        docx: {
          filename: buildFilename(fullName, body.startIso, body.endIso, "docx"),
          base64: docxBuffer.toString("base64"),
        },
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[generate] failed:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function buildFilename(fullName: string, startIso: string, endIso: string, ext: string) {
  const safe = fullName.replace(/[^a-z0-9]+/gi, "-").replace(/(^-|-$)/g, "");
  const s = format(new Date(startIso), "yyyyMMdd");
  const e = format(new Date(endIso), "yyyyMMdd");
  return `weekly-report_${safe}_${s}-${e}.${ext}`;
}
