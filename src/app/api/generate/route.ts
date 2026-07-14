import { NextResponse } from "next/server";
import { format } from "date-fns";
import { renderReportDocx } from "@/lib/docx";
import {
  detectReportLanguage,
  type ReportLanguage,
} from "@/lib/language";
import { generateReportSections } from "@/lib/llm";
import { renderReportPdfFromPayload } from "@/lib/pdf";
import { loadSettings } from "@/lib/settings";
import { fetchUserMessages, getUser } from "@/lib/slack";
import type { LlmSettings } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface GenerateRequestBody {
  userId: string;
  startIso: string;
  endIso: string;
  channel?: string;
  fullName?: string;
  jobTitle?: string;
  format?: "docx" | "pdf" | "both";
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

    const settings = await loadSettings();
    const channel = body.channel || settings.channel;
    const llmSettings: LlmSettings = { ...settings.llm, ...(body.llm ?? {}) };

    const user = await getUser(body.userId);
    if (!user) {
      return NextResponse.json({ error: "Slack user not found." }, { status: 404 });
    }

    const messages = await fetchUserMessages({
      channel,
      userId: body.userId,
      startIso: body.startIso,
      endIso: body.endIso,
    });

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

    const wantsPdf = body.format === "pdf" || body.format === "both" || !body.format;
    const wantsDocx = body.format === "docx" || body.format === "both" || !body.format;

    // DOCX and PDF are independent (PDF is built directly from the payload,
    // not from the DOCX buffer), so we render both concurrently to shave
    // ~1-3 seconds off the total request time.
    const [docxBuffer, pdfBuffer] = await Promise.all([
      wantsDocx ? renderReportDocx(reportPayload) : Promise.resolve(null),
      wantsPdf ? renderReportPdfFromPayload(reportPayload) : Promise.resolve(null),
    ]);

    return NextResponse.json({
      user: { id: user.id, fullName, jobTitle },
      channel,
      period: { startDate, endDate, date },
      messagesCount: messages.length,
      language,
      sections,
      files: {
        docx: docxBuffer
          ? {
              filename: buildFilename(fullName, body.startIso, body.endIso, "docx"),
              base64: docxBuffer.toString("base64"),
            }
          : undefined,
        pdf: pdfBuffer
          ? {
              filename: buildFilename(fullName, body.startIso, body.endIso, "pdf"),
              base64: pdfBuffer.toString("base64"),
            }
          : undefined,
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
