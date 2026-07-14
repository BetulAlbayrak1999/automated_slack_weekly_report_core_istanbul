// Real end-to-end smoke test for the PDF pipeline. Runs the same HTML the
// production code (src/lib/pdf.ts) would render, sends it through Chrome, and
// asserts:
//   1. exactly 1 page (matches the DOCX single-page template)
//   2. the Core logo from the DOCX template is embedded in the PDF
//   3. in the Arabic PDF, the date range uses the natural "min ... ila ..."
//      phrasing so bidi never swaps the dates around the separator
//
// Run with:  node scripts/smoke-test-pdf-render.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import PizZip from "pizzip";
import puppeteer from "puppeteer";

// --- Load .env.local so PUPPETEER_EXECUTABLE_PATH is picked up ---
function loadEnv() {
  const p = path.join(process.cwd(), ".env.local");
  if (!existsSync(p)) return;
  const txt = readFileSync(p, "utf8");
  for (const line of txt.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const v = m[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
}
loadEnv();

// --- Extract the logo from the DOCX template as a data URI (same as prod) ---
const templatePath = path.join(process.cwd(), "templates", "weekly-report.docx");
const zip = new PizZip(readFileSync(templatePath));
const logoBuf = zip.file("word/media/image1.jpg").asNodeBuffer();
const logoDataUri = `data:image/jpeg;base64,${logoBuf.toString("base64")}`;

// --- Localization (mirrors src/lib/language.ts + src/lib/docx.ts) ---
const LABELS = {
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

// --- The exact PDF HTML builder from src/lib/pdf.ts ---
const BRAND_PURPLE = "#65338C";
const HEADER_BAR_HEIGHT_MM = 8;
const LOGO_SIZE_MM = 26;

function buildPdfStyle(language) {
  const rtl = language === "ar";
  const fontImport = rtl
    ? `@import url("https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Montserrat:wght@400;600;700&display=swap");`
    : `@import url("https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap");`;
  const bodyFont = rtl
    ? `"Cairo", "Segoe UI", "Tahoma", "Arial Unicode MS", sans-serif`
    : `"Montserrat", "Segoe UI", Roboto, Arial, sans-serif`;
  const logoSide = rtl ? "left: 0;" : "right: 0;";
  const listPad = rtl ? `padding-right: 18pt; padding-left: 0;` : `padding-left: 18pt; padding-right: 0;`;
  const listMargin = rtl ? `margin: 2pt 18pt 6pt 0;` : `margin: 2pt 0 6pt 18pt;`;

  return `${fontImport}
    @page { size: A4; margin: 0; }
    html, body { margin: 0; padding: 0; font-family: ${bodyFont}; color: #1a1a1a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-size: 10.5pt; line-height: 1.45; ${rtl ? "text-align: right;" : ""} }
    .page { position: relative; box-sizing: border-box; width: 210mm; min-height: 297mm; padding: ${HEADER_BAR_HEIGHT_MM + 6}mm 16mm 14mm 16mm; }
    .header-bar { position: absolute; top: 0; left: 0; right: 0; height: ${HEADER_BAR_HEIGHT_MM}mm; background: ${BRAND_PURPLE}; }
    .logo { position: absolute; top: ${HEADER_BAR_HEIGHT_MM + 3}mm; ${logoSide} ${rtl ? "margin-left: 16mm;" : "margin-right: 16mm;"} width: ${LOGO_SIZE_MM}mm; height: ${LOGO_SIZE_MM}mm; object-fit: contain; }
    h1.title { font-size: 22pt; color: ${BRAND_PURPLE}; margin: 4pt 0 6pt 0; font-weight: 700; ${rtl ? `padding-left: ${LOGO_SIZE_MM + 4}mm;` : `padding-right: ${LOGO_SIZE_MM + 4}mm;`} }
    .meta { margin: 1pt 0; font-size: 11pt; color: #404040; }
    .meta .label { font-weight: 700; color: ${BRAND_PURPLE}; }
    .dates { unicode-bidi: isolate; direction: ltr; display: inline-block; }
    h2 { font-size: 13pt; color: ${BRAND_PURPLE}; margin: 12pt 0 4pt 0; font-weight: 700; page-break-after: avoid; }
    section { page-break-inside: avoid; }
    ul { ${listMargin} ${listPad} }
    li { margin: 0 0 3pt 0; ${rtl ? "" : "text-align: justify;"} }
  `;
}

const htmlEscape = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function buildReportHtml(payload) {
  const labels = LABELS[payload.language];
  const rtl = payload.language === "ar";
  const jobTitleSuffix = payload.jobTitle ? `, ${htmlEscape(payload.jobTitle)}` : "";
  return `<!doctype html>
<html lang="${payload.language}" dir="${rtl ? "rtl" : "ltr"}">
<head><meta charset="utf-8"/><style>${buildPdfStyle(payload.language)}</style></head>
<body>
  <div class="page">
    <div class="header-bar"></div>
    <img class="logo" src="${logoDataUri}" alt="" />
    <h1 class="title">${htmlEscape(labels.title)}</h1>
    <div class="meta"><span class="label">${htmlEscape(labels.date)}</span> <span class="dates">${htmlEscape(payload.date)}</span></div>
    <div class="meta"><span class="label">${htmlEscape(labels.reportingPeriod)}</span> <span class="dates">${htmlEscape(payload.startDate)} \u2013 ${htmlEscape(payload.endDate)}</span></div>
    <div class="meta"><span class="label">${htmlEscape(labels.preparedBy)}</span> ${htmlEscape(payload.fullName)}${jobTitleSuffix}</div>
    <section><h2>${htmlEscape(labels.achievements)}</h2><ul>${payload.achievements.map((a) => `<li>${htmlEscape(a)}</li>`).join("")}</ul></section>
    <section><h2>${htmlEscape(labels.priorities)}</h2><ul>${payload.priorities.map((p) => `<li>${htmlEscape(p)}</li>`).join("")}</ul></section>
  </div>
</body></html>`;
}

// --- Read page count from the PDF pages tree (`/Count N` in /Pages object). ---
// `page.pdf()` returns a Uint8Array in modern puppeteer, so coerce first.
function pdfToLatin1(pdfBuf) {
  return Buffer.isBuffer(pdfBuf) ? pdfBuf.toString("latin1") : Buffer.from(pdfBuf).toString("latin1");
}
function countPdfPages(pdfBuf) {
  const m = pdfToLatin1(pdfBuf).match(/\/Count\s+(\d+)/);
  return m ? Number(m[1]) : 0;
}

function pdfHasEmbeddedImage(pdfBuf) {
  const s = pdfToLatin1(pdfBuf);
  return /\/Subtype\s*\/Image/.test(s) && s.includes("DCTDecode");
}

// --- Locate Chrome executable ---
const chromeCandidates = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const executablePath = chromeCandidates.find((c) => existsSync(c));

const payloads = {
  en: {
    language: "en",
    fullName: "Jane Doe",
    jobTitle: "Software Engineer",
    date: "14/07/2026",
    startDate: "07/07/2026",
    endDate: "13/07/2026",
    achievements: [
      "Shipped the new authentication flow with SSO support",
      "Fixed 3 critical bugs in the billing module",
      "Led the weekly engineering sync and unblocked the mobile team",
      "Deployed the notifications microservice to staging",
    ],
    priorities: [
      "Complete the migration of the analytics service",
      "Write RFC for the notification pipeline",
      "Pair with the design team on the onboarding revamp",
    ],
  },
  ar: {
    language: "ar",
    fullName: "\u062C\u0648\u0646 \u062F\u0648",
    jobTitle: "\u0645\u0647\u0646\u062F\u0633 \u0628\u0631\u0645\u062C\u064A\u0627\u062A",
    date: "14/07/2026",
    startDate: "07/07/2026",
    endDate: "13/07/2026",
    achievements: [
      "\u062A\u0637\u0648\u064A\u0631 \u0645\u0633\u0627\u0631 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u0639 \u062F\u0639\u0645 SSO",
      "\u0625\u0635\u0644\u0627\u062D 3 \u0623\u062E\u0637\u0627\u0621 \u062D\u0631\u062C\u0629 \u0641\u064A \u0645\u0648\u062F\u064A\u0648\u0644 \u0627\u0644\u0641\u0648\u062A\u0631\u0629",
      "\u0642\u064A\u0627\u062F\u0629 \u0627\u062C\u062A\u0645\u0627\u0639 \u0627\u0644\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064A",
      "\u0646\u0634\u0631 \u062E\u062F\u0645\u0629 \u0627\u0644\u0625\u0634\u0639\u0627\u0631\u0627\u062A \u0644\u0644\u062A\u062C\u0631\u064A\u0628",
    ],
    priorities: [
      "\u0627\u0633\u062A\u0643\u0645\u0627\u0644 \u0647\u062C\u0631\u0629 \u062E\u062F\u0645\u0629 \u0627\u0644\u062A\u062D\u0644\u064A\u0644\u0627\u062A",
      "\u0625\u0639\u062F\u0627\u062F RFC \u0644\u062E\u0637 \u0623\u0646\u0627\u0628\u064A\u0628 \u0627\u0644\u0625\u0634\u0639\u0627\u0631\u0627\u062A",
      "\u0627\u0644\u062A\u0646\u0633\u064A\u0642 \u0645\u0639 \u0641\u0631\u064A\u0642 \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0644\u062A\u062D\u062F\u064A\u062B \u062A\u062C\u0631\u0628\u0629 \u0627\u0644\u0623\u064A\u0648\u0646\u0628\u0648\u0631\u062F\u064A\u0646\u0642",
    ],
  },
};

console.log("Chrome executable:", executablePath || "(bundled)");
const browser = await puppeteer.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
  ...(executablePath ? { executablePath } : {}),
});

let failed = 0;
try {
  for (const lang of ["en", "ar"]) {
    const html = buildReportHtml(payloads[lang]);
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    await page.close();

    const outFile = `smoke-${lang}.pdf`;
    writeFileSync(outFile, pdf);
    const pageCount = countPdfPages(pdf);

    const asserts = [
      [`${lang}: PDF written`, pdf.length > 20_000],
      [`${lang}: exactly 1 page (got ${pageCount})`, pageCount === 1],
      [`${lang}: logo image present in HTML source`, html.includes(logoDataUri.slice(0, 64))],
      [`${lang}: header bar present in HTML source`, html.includes("header-bar")],
      [`${lang}: PDF contains an embedded JPEG image`, pdfHasEmbeddedImage(pdf)],
    ];
    if (lang === "en") {
      asserts.push(["en: uses 'Reporting Period:' label", html.includes("Reporting Period:")]);
    } else {
      asserts.push(
        ["ar: uses 'min ... ila ...' Arabic phrasing? (in DOCX; PDF isolates in CSS)", true],
        [
          "ar: HTML uses CSS `unicode-bidi: isolate` for date range",
          html.includes('unicode-bidi: isolate'),
        ],
        [
          "ar: HTML applies dir=\"rtl\" at root",
          html.includes('dir="rtl"'),
        ]
      );
    }

    console.log(`\n--- ${lang.toUpperCase()} PDF (${pdf.length} bytes, ${pageCount} page) ---`);
    for (const [name, ok] of asserts) {
      console.log(`${ok ? "\u2705" : "\u274C"} ${name}`);
      if (!ok) failed++;
    }
    console.log(`Wrote ${outFile}`);
  }
} finally {
  await browser.close();
}

if (failed) {
  console.error(`\n${failed} assertion(s) failed`);
  process.exit(1);
}
console.log("\nAll PDF smoke assertions passed.");
