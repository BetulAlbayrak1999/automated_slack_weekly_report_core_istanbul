import type { SlackMessageSummary } from "./types";

export type ReportLanguage = "en" | "ar";

export interface ReportLabels {
  title: string;
  date: string;
  reportingPeriod: string;
  preparedBy: string;
  achievements: string;
  priorities: string;
}

const LABELS: Record<ReportLanguage, ReportLabels> = {
  en: {
    title: "Weekly Report",
    date: "Date:",
    reportingPeriod: "Reporting Period:",
    preparedBy: "Prepared by:",
    achievements: "This Week\u2019s Achievements:",
    priorities: "Next Week\u2019s Priorities",
  },
  ar: {
    title: "\u062A\u0642\u0631\u064A\u0631 \u0623\u0633\u0628\u0648\u0639\u064A",
    date: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E:",
    reportingPeriod: "\u0641\u062A\u0631\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631:",
    preparedBy: "\u0625\u0639\u062F\u0627\u062F:",
    achievements: "\u0625\u0646\u062C\u0627\u0632\u0627\u062A \u0647\u0630\u0627 \u0627\u0644\u0623\u0633\u0628\u0648\u0639:",
    priorities: "\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0627\u0644\u0642\u0627\u062F\u0645",
  },
};

const LANGUAGE_NAME: Record<ReportLanguage, string> = {
  en: "English",
  ar: "Arabic",
};

export function getReportLabels(lang: ReportLanguage): ReportLabels {
  return LABELS[lang];
}

export function getLanguageName(lang: ReportLanguage): string {
  return LANGUAGE_NAME[lang];
}

export function isRtl(lang: ReportLanguage): boolean {
  return lang === "ar";
}

// Arabic Unicode blocks: main (U+0600-06FF), Supplement (0750-077F),
// Extended-A (08A0-08FF), Presentation-A (FB50-FDFF), Presentation-B (FE70-FEFF).
const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LATIN_LETTER_RE = /[A-Za-z]/g;

/**
 * Heuristic language detection for a batch of Slack messages.
 *
 * We only look at "content" characters (Arabic vs Latin letters) and ignore
 * timestamps, mentions, emoji, punctuation, etc.  If Arabic content clearly
 * dominates Latin content, we treat the report as Arabic; otherwise English.
 */
export function detectReportLanguage(
  messages: Pick<SlackMessageSummary, "text" | "threadReplies">[]
): ReportLanguage {
  let arabic = 0;
  let latin = 0;

  const visit = (m: { text: string; threadReplies?: { text: string }[] }) => {
    const t = m.text ?? "";
    arabic += (t.match(ARABIC_RE) ?? []).length;
    latin += (t.match(LATIN_LETTER_RE) ?? []).length;
    for (const r of m.threadReplies ?? []) {
      const rt = r.text ?? "";
      arabic += (rt.match(ARABIC_RE) ?? []).length;
      latin += (rt.match(LATIN_LETTER_RE) ?? []).length;
    }
  };
  for (const m of messages) visit(m);

  // No signal at all -> default to English.
  if (arabic === 0 && latin === 0) return "en";

  // Any meaningful amount of Arabic wins: check-ins in Arabic often still
  // include Latin tokens (project names, tickets, URLs), so we bias toward
  // Arabic when it makes up >=30% of the letter characters we saw.
  const total = arabic + latin;
  return arabic / total >= 0.3 ? "ar" : "en";
}
