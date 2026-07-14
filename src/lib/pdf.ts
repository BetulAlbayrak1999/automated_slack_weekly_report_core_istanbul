import { promises as fs } from "node:fs";
import mammoth from "mammoth";
import puppeteer, { type Browser } from "puppeteer";
import { getTemplateAssets } from "./docx";
import { getReportLabels, isRtl, type ReportLanguage } from "./language";
import type { ReportPayload } from "./types";

// Prints once per server process so we can confirm the (updated) module actually
// got loaded when the app boots. If you don't see this line in the dev-server
// terminal after a full restart, the old compiled code is still in memory.
console.log(
  "[pdf] module loaded  \u00b7  PUPPETEER_EXECUTABLE_PATH=",
  process.env.PUPPETEER_EXECUTABLE_PATH || "(not set)"
);

let browserPromise: Promise<Browser> | null = null;

/**
 * Try, in order:
 *  1. PUPPETEER_EXECUTABLE_PATH env var (user override)
 *  2. Puppeteer's bundled Chromium
 *  3. System Chrome / Edge (common install paths on Windows/macOS/Linux)
 *
 * This means the app keeps working even if `npx puppeteer browsers install chrome`
 * was skipped or the cache dir moved.
 */
async function firstExisting(paths: string[]): Promise<string | null> {
  for (const p of paths) {
    if (!p) continue;
    try {
      await fs.access(p);
      return p;
    } catch {
      // keep looking
    }
  }
  return null;
}

async function resolveChromeExecutable(): Promise<string | undefined> {
  const override = process.env.PUPPETEER_EXECUTABLE_PATH?.trim();
  if (override) {
    // Confirm the file actually exists so we don't hand puppeteer a bad path.
    try {
      await fs.access(override);
      console.log(`[pdf] Using PUPPETEER_EXECUTABLE_PATH: ${override}`);
      return override;
    } catch {
      console.warn(
        `[pdf] PUPPETEER_EXECUTABLE_PATH is set but the file does not exist: ${override}`
      );
    }
  }

  const candidates = [
    // Windows
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    // macOS
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    // Linux
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
  ];
  const found = await firstExisting(candidates);
  if (found) {
    console.log(`[pdf] Auto-detected browser: ${found}`);
    return found;
  }
  console.warn(
    "[pdf] No system Chrome / Edge found and PUPPETEER_EXECUTABLE_PATH is not set. " +
      "Falling back to Puppeteer's bundled Chromium (likely to fail if it wasn't downloaded)."
  );
  return undefined;
}

async function launchBrowser(): Promise<Browser> {
  const commonOpts = {
    headless: true as const,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  };

  // Prefer a known-good system Chrome / Edge (or the user's PUPPETEER_EXECUTABLE_PATH).
  // Falls through to Puppeteer's bundled Chromium only if none exist on disk.
  const executablePath = await resolveChromeExecutable();
  if (executablePath) {
    console.log(`[pdf] Launching Chrome from: ${executablePath}`);
    try {
      return await puppeteer.launch({ ...commonOpts, executablePath });
    } catch (err) {
      console.warn(
        `[pdf] Failed to launch ${executablePath}, falling back to bundled Chromium.`,
        err instanceof Error ? err.message : err
      );
    }
  }

  try {
    return await puppeteer.launch(commonOpts);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Could not launch Chrome/Chromium for PDF export.\n${msg}\n\n` +
        `Fixes:\n` +
        `  1. Set PUPPETEER_EXECUTABLE_PATH in .env.local to a chrome/edge binary, e.g.\n` +
        `     PUPPETEER_EXECUTABLE_PATH=C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe\n` +
        `  2. Or install Google Chrome / Microsoft Edge on this machine.\n` +
        `  3. Or run:  npx puppeteer browsers install chrome`
    );
  }
}

async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = launchBrowser().catch((err) => {
      // Reset so a later attempt can retry after the user installs Chrome.
      browserPromise = null;
      throw err;
    });
  }
  return browserPromise;
}

/**
 * Kick off the Chromium launch as soon as the server boots so the first user
 * request doesn't pay the 1-3s browser cold-start cost. Errors are swallowed
 * here on purpose \u2014 they'll surface again (with a helpful message) when a
 * real PDF request comes in.
 */
export function warmupPdfBrowser(): void {
  getBrowser().catch(() => {
    /* deferred until first real request */
  });
}

// Design tokens matching the DOCX template.
const BRAND_PURPLE = "#65338C";
const HEADER_BAR_HEIGHT_MM = 8;
const LOGO_SIZE_MM = 26;

/**
 * CSS that mirrors the visual language of the DOCX template (purple accent bar
 * across the top, floating Core logo, Montserrat/Cairo body) while
 * aggressively packing content so a typical weekly report fits on one A4 page.
 */
function buildPdfStyle(language: ReportLanguage): string {
  const rtl = isRtl(language);
  // Cairo covers Arabic glyphs beautifully at all weights; Montserrat covers Latin.
  const fontImport = rtl
    ? `@import url("https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Montserrat:wght@400;600;700&display=swap");`
    : `@import url("https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap");`;

  const bodyFont = rtl
    ? `"Cairo", "Segoe UI", "Tahoma", "Arial Unicode MS", sans-serif`
    : `"Montserrat", "Segoe UI", Roboto, Arial, sans-serif`;

  // In RTL the logo lives on the physical LEFT (mirrored from LTR), matching
  // the same mirror we do in the DOCX header.
  const logoSide = rtl ? "left: 0;" : "right: 0;";

  const listPadStart = rtl
    ? `padding-right: 18pt; padding-left: 0;`
    : `padding-left: 18pt; padding-right: 0;`;
  const listMargin = rtl
    ? `margin: 2pt 18pt 6pt 0;`
    : `margin: 2pt 0 6pt 18pt;`;

  return `
  ${fontImport}

  /* Compact A4 page. Content is padded via .page so the top purple bar and
     the anchored logo can extend edge-to-edge. */
  @page { size: A4; margin: 0; }

  html, body {
    margin: 0;
    padding: 0;
    font-family: ${bodyFont};
    color: #1a1a1a;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  body {
    font-size: 10.5pt;
    line-height: 1.45;
    ${rtl ? "text-align: right;" : ""}
  }

  .page {
    position: relative;
    box-sizing: border-box;
    width: 210mm;
    min-height: 297mm;
    padding: ${HEADER_BAR_HEIGHT_MM + 6}mm 16mm 14mm 16mm;
  }
  .header-bar {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: ${HEADER_BAR_HEIGHT_MM}mm;
    background: ${BRAND_PURPLE};
  }
  .logo {
    position: absolute;
    top: ${HEADER_BAR_HEIGHT_MM + 3}mm;
    ${logoSide}
    ${rtl ? `margin-left: 16mm;` : `margin-right: 16mm;`}
    width: ${LOGO_SIZE_MM}mm;
    height: ${LOGO_SIZE_MM}mm;
    object-fit: contain;
  }

  h1.title {
    font-size: 22pt;
    color: ${BRAND_PURPLE};
    margin: 4pt 0 6pt 0;
    padding-bottom: 0;
    font-weight: 700;
    /* leave space so the title never overlaps the anchored logo */
    ${rtl ? `padding-left: ${LOGO_SIZE_MM + 4}mm;` : `padding-right: ${LOGO_SIZE_MM + 4}mm;`}
  }

  .meta {
    margin: 1pt 0;
    font-size: 11pt;
    color: #404040;
  }
  .meta .label { font-weight: 700; color: ${BRAND_PURPLE}; }
  /* Isolate any inline date so bidi never swaps its segments. */
  .dates {
    unicode-bidi: isolate;
    direction: ltr;
    display: inline-block;
  }

  h2 {
    font-size: 13pt;
    color: ${BRAND_PURPLE};
    margin: 12pt 0 4pt 0;
    font-weight: 700;
    page-break-after: avoid;
  }
  section { page-break-inside: avoid; }

  ul {
    ${listMargin}
    ${listPadStart}
  }
  li {
    margin: 0 0 3pt 0;
    ${rtl ? "" : "text-align: justify;"}
  }
`;
}

function htmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Build the report as standalone HTML directly from the payload. Mirrors the
 * DOCX template layout (purple top bar + floating Core logo + brand-colored
 * headings) so the PDF and the DOCX look like the same document.
 */
async function buildReportHtml(payload: ReportPayload): Promise<string> {
  const labels = getReportLabels(payload.language);
  const rtl = isRtl(payload.language);
  const style = buildPdfStyle(payload.language);
  const { logoDataUri } = await getTemplateAssets();
  const jobTitleSuffix = payload.jobTitle ? `, ${htmlEscape(payload.jobTitle)}` : "";

  const achievements = payload.achievements
    .map((a) => `<li>${htmlEscape(a)}</li>`)
    .join("");
  const priorities = payload.priorities
    .map((p) => `<li>${htmlEscape(p)}</li>`)
    .join("");

  const logoHtml = logoDataUri
    ? `<img class="logo" src="${logoDataUri}" alt="" />`
    : "";

  return `<!doctype html>
<html lang="${payload.language}" dir="${rtl ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8"/>
<style>${style}</style>
</head>
<body>
  <div class="page">
    <div class="header-bar"></div>
    ${logoHtml}

    <h1 class="title">${htmlEscape(labels.title)}</h1>

    <div class="meta">
      <span class="label">${htmlEscape(labels.date)}</span>
      <span class="dates">${htmlEscape(payload.date)}</span>
    </div>
    <div class="meta">
      <span class="label">${htmlEscape(labels.reportingPeriod)}</span>
      ${
        rtl
          ? // Mirror the natural Arabic phrasing used in the DOCX so both
            // documents read identically: "\u0645\u0646 &lt;start&gt; \u0625\u0644\u0649 &lt;end&gt;".
            // The Arabic words between the dates prevent any bidi reordering,
            // so we don't need explicit LTR isolation here.
            `\u0645\u0646 <span class="dates">${htmlEscape(payload.startDate)}</span> \u0625\u0644\u0649 <span class="dates">${htmlEscape(payload.endDate)}</span>`
          : `<span class="dates">${htmlEscape(payload.startDate)} \u2013 ${htmlEscape(payload.endDate)}</span>`
      }
    </div>
    <div class="meta">
      <span class="label">${htmlEscape(labels.preparedBy)}</span>
      ${htmlEscape(payload.fullName)}${jobTitleSuffix}
    </div>

    <section>
      <h2>${htmlEscape(labels.achievements)}</h2>
      <ul>${achievements}</ul>
    </section>

    <section>
      <h2>${htmlEscape(labels.priorities)}</h2>
      <ul>${priorities}</ul>
    </section>
  </div>
</body>
</html>`;
}

/**
 * Render the HTML to a PDF buffer.
 *
 * Uses `waitUntil: "domcontentloaded"` (fast) and then explicitly waits for
 * font faces to load via `document.fonts.ready`. This is materially faster
 * than `waitUntil: "load"` while still guaranteeing Arabic/Latin glyphs
 * render with the right typeface.
 *
 * We pass `preferCSSPageSize: true` so the CSS `@page { size: A4; margin: 0 }`
 * is honored and the PDF respects the tight layout defined by `.page` (which
 * keeps the report on a single sheet for typical content).
 */
async function htmlToPdfBuffer(html: string): Promise<Buffer> {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    await page.evaluate(() =>
      "fonts" in document
        ? (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts
            .ready
        : Promise.resolve()
    );
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
    });
    return Buffer.from(pdf);
  } finally {
    await page.close();
  }
}

/**
 * Preferred PDF path: build straight from the report payload. Faster and
 * decoupled from the DOCX pipeline (so both can run in parallel).
 */
export async function renderReportPdfFromPayload(
  payload: ReportPayload
): Promise<Buffer> {
  return htmlToPdfBuffer(await buildReportHtml(payload));
}

/**
 * Legacy PDF path: convert an existing DOCX buffer to HTML via mammoth, then
 * render. Kept for smoke tests and any caller that already has a DOCX buffer.
 * Prefer `renderReportPdfFromPayload` in production code.
 */
export async function renderReportPdf(
  docxBuffer: Buffer,
  language: ReportLanguage = "en"
): Promise<Buffer> {
  const { value: bodyHtml } = await mammoth.convertToHtml(
    { buffer: docxBuffer },
    {
      styleMap: [
        "p[style-name='Heading 1'] => h1:fresh",
        "p[style-name='Heading 2'] => h2:fresh",
        "p[style-name='Heading 3'] => h3:fresh",
      ],
    }
  );

  const rtl = isRtl(language);
  const full = `<!doctype html>
<html lang="${language}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"/>
<style>${buildPdfStyle(language)}</style>
</head><body>${bodyHtml}</body></html>`;

  return htmlToPdfBuffer(full);
}
