import { promises as fs } from "node:fs";
import path from "node:path";
import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";
import { isRtl, type ReportLanguage } from "./language";
import type { ReportPayload } from "./types";

const TEMPLATE_PATH = path.join(process.cwd(), "templates", "weekly-report.docx");
const DOCUMENT_XML_PATH = "word/document.xml";
const HEADER_XML_PATH = "word/header1.xml";

// U+200E LEFT-TO-RIGHT MARK. A single strong-LTR character that Word (2007+)
// respects reliably. Placing it around a numeric segment forces that segment
// to render left-to-right inside an RTL paragraph, so date formats like
// "07/07/2026 - 13/07/2026" stay in source order visually.
const LRM = "\u200E";

/**
 * Exact lines that appear as static text inside templates/weekly-report.docx.
 * We replace each of these atomically with the appropriate localized version
 * so we can control both the label AND the surrounding text format at once
 * (essential for Arabic where the date separator needs different phrasing to
 * survive Word's bidi algorithm).
 *
 * Keep the "from" strings byte-for-byte identical to the runs inside the
 * template (curly apostrophes matter).
 */
type LinePattern = { from: string; en: string; ar: string };

const TEMPLATE_LINES: LinePattern[] = [
  {
    from: "Weekly Report",
    en: "Weekly Report",
    ar: "\u062A\u0642\u0631\u064A\u0631 \u0623\u0633\u0628\u0648\u0639\u064A",
  },
  {
    from: "Date: {date}",
    en: "Date: {date}",
    // Wrap {date} in LRM marks so Word doesn't try to reorder its digits.
    ar: `\u0627\u0644\u062A\u0627\u0631\u064A\u062E: ${LRM}{date}${LRM}`,
  },
  {
    from: "Reporting Period: {startDate} \u2013 {endDate}",
    en: "Reporting Period: {startDate} \u2013 {endDate}",
    // Natural Arabic phrasing "\u0645\u0646 X \u0625\u0644\u0649 Y"; the Arabic words
    // between the dates prevent bidi from swapping the range order. LRM marks
    // around each date are a defensive belt-and-suspenders.
    ar: `\u0641\u062A\u0631\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631: \u0645\u0646 ${LRM}{startDate}${LRM} \u0625\u0644\u0649 ${LRM}{endDate}${LRM}`,
  },
  {
    from: "Prepared by: {fullName}, {jobTitle}",
    en: "Prepared by: {fullName}, {jobTitle}",
    ar: "\u0625\u0639\u062F\u0627\u062F: {fullName}\u060C {jobTitle}",
  },
  {
    from: "This Week\u2019s Achievements:",
    en: "This Week\u2019s Achievements:",
    ar: "\u0625\u0646\u062C\u0627\u0632\u0627\u062A \u0647\u0630\u0627 \u0627\u0644\u0623\u0633\u0628\u0648\u0639:",
  },
  {
    from: "Next Week\u2019s Priorities",
    en: "Next Week\u2019s Priorities",
    ar: "\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0627\u0644\u0642\u0627\u062F\u0645",
  },
];

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function reEscape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Replace each recognized template line with the localized version for the
 * requested language.  For English this is essentially a no-op; for Arabic
 * the lines are rewritten (including the date separator and format) so the
 * whole line reads naturally without triggering bidi reordering.
 */
function localizeLinesInXml(xml: string, language: ReportLanguage): string {
  let out = xml;
  for (const line of TEMPLATE_LINES) {
    const to = language === "ar" ? line.ar : line.en;
    if (line.from === to) continue;
    out = out.replace(new RegExp(reEscape(line.from), "g"), escapeXml(to));
  }
  return out;
}

/**
 * Inject Word's right-to-left properties throughout the document body so
 * paragraphs, runs and the section all render RTL when the report is in Arabic.
 *
 *  - `<w:bidi/>` on every `<w:pPr>` and on `<w:sectPr>` -> paragraph / section
 *    direction is RTL and Arabic text is aligned to the right by default.
 *  - `<w:rtl/>` on every `<w:rPr>`                      -> run-level RTL flag
 *    Word uses when picking which font (cs vs latin) to use for a character.
 */
function injectRtlInXml(xml: string): string {
  return xml
    .replace(/<w:pPr>/g, "<w:pPr><w:bidi/>")
    .replace(/<w:rPr>/g, "<w:rPr><w:rtl/>")
    .replace(/<w:sectPr\b([^>]*)>/g, "<w:sectPr$1><w:bidi/>");
}

/**
 * Mirror the horizontally-anchored logo image in the page header to the
 * physical LEFT of the page. In the source template the logo is anchored on
 * the right (posOffset ~= 5.4M EMU from column start), which collides with
 * the right-aligned Arabic title. Anchoring it to margin-left keeps the
 * design symmetric while giving the RTL title room to breathe.
 */
function mirrorHeaderLogoForRtl(headerXml: string): string {
  return headerXml.replace(
    /<wp:positionH\s+relativeFrom="column">\s*<wp:posOffset>\d+<\/wp:posOffset>\s*<\/wp:positionH>/g,
    '<wp:positionH relativeFrom="margin"><wp:align>left</wp:align></wp:positionH>'
  );
}

// ---------- Template caching ----------

interface CachedTemplate {
  buffer: Buffer;
  mtimeMs: number;
}

let templateCache: CachedTemplate | null = null;

/**
 * Read the .docx template from disk once and cache its bytes in memory.
 * The cache invalidates automatically when the file's mtime changes so
 * `python scripts/prepare_template.py` re-runs are picked up without a
 * server restart.
 */
async function loadTemplate(): Promise<Buffer> {
  const stat = await fs.stat(TEMPLATE_PATH);
  if (templateCache && templateCache.mtimeMs === stat.mtimeMs) {
    return templateCache.buffer;
  }
  const buffer = await fs.readFile(TEMPLATE_PATH);
  templateCache = { buffer, mtimeMs: stat.mtimeMs };
  return buffer;
}

/** Preload the template so the first report doesn't pay disk-read latency. */
export function warmupDocxTemplate(): Promise<Buffer> {
  return loadTemplate();
}

// ---------- Template asset extraction ----------

interface TemplateAssets {
  /** JPEG logo (word/media/image1.jpg) as `data:image/jpeg;base64,...` */
  logoDataUri: string | null;
}

let assetsCache: TemplateAssets | null = null;

/**
 * Pull re-usable assets (right now: the Core logo image) out of the DOCX
 * template so `pdf.ts` can reuse them in the HTML-based PDF without ever
 * touching disk again.
 */
export async function getTemplateAssets(): Promise<TemplateAssets> {
  if (assetsCache) return assetsCache;
  const buffer = await loadTemplate();
  const zip = new PizZip(buffer);
  const logoFile = zip.file("word/media/image1.jpg");
  const logoDataUri = logoFile
    ? `data:image/jpeg;base64,${logoFile.asNodeBuffer().toString("base64")}`
    : null;
  assetsCache = { logoDataUri };
  return assetsCache;
}

// ---------- Rendering ----------

export async function renderReportDocx(payload: ReportPayload): Promise<Buffer> {
  const templateBuffer = await loadTemplate();
  const zip = new PizZip(templateBuffer);

  const originalXml = zip.file(DOCUMENT_XML_PATH)?.asText();
  if (!originalXml) {
    throw new Error(
      `Template ${TEMPLATE_PATH} is missing ${DOCUMENT_XML_PATH} \u2014 is it a valid .docx?`
    );
  }

  let xml = localizeLinesInXml(originalXml, payload.language);
  if (isRtl(payload.language)) {
    xml = injectRtlInXml(xml);

    const headerXml = zip.file(HEADER_XML_PATH)?.asText();
    if (headerXml) {
      zip.file(HEADER_XML_PATH, mirrorHeaderLogoForRtl(headerXml));
    }
  }
  zip.file(DOCUMENT_XML_PATH, xml);

  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: "{", end: "}" },
  });

  doc.render({
    date: payload.date,
    startDate: payload.startDate,
    endDate: payload.endDate,
    fullName: payload.fullName,
    jobTitle: payload.jobTitle || "\u2013",
    achievements: payload.achievements,
    priorities: payload.priorities,
  });

  return doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" });
}
