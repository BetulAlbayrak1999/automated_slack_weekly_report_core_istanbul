// Smoke test the Arabic DOCX pipeline end-to-end (without running Next.js):
//  1. read the base template
//  2. rewrite the whole English lines with their Arabic counterparts (including
//     the natural "min ... ila ..." date phrasing and LRM marks around each date)
//  3. inject RTL properties + mirror the logo in the page header
//  4. run docxtemplater with Arabic bullet content
//  5. write smoke-ar.docx and assert the expected markers are present
//
// Run with:  node scripts/smoke-test-arabic-docx.mjs
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";

const templatePath = path.join(process.cwd(), "templates", "weekly-report.docx");
const outPath = path.join(process.cwd(), "smoke-ar.docx");

const LRM = "\u200E";

// Whole-line replacements (must match src/lib/docx.ts TEMPLATE_LINES).
const LINE_REPLACEMENTS = [
  ["Weekly Report", "\u062A\u0642\u0631\u064A\u0631 \u0623\u0633\u0628\u0648\u0639\u064A"],
  ["Date: {date}", `\u0627\u0644\u062A\u0627\u0631\u064A\u062E: ${LRM}{date}${LRM}`],
  [
    "Reporting Period: {startDate} \u2013 {endDate}",
    `\u0641\u062A\u0631\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631: \u0645\u0646 ${LRM}{startDate}${LRM} \u0625\u0644\u0649 ${LRM}{endDate}${LRM}`,
  ],
  [
    "Prepared by: {fullName}, {jobTitle}",
    "\u0625\u0639\u062F\u0627\u062F: {fullName}\u060C {jobTitle}",
  ],
  [
    "This Week\u2019s Achievements:",
    "\u0625\u0646\u062C\u0627\u0632\u0627\u062A \u0647\u0630\u0627 \u0627\u0644\u0623\u0633\u0628\u0648\u0639:",
  ],
  [
    "Next Week\u2019s Priorities",
    "\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0627\u0644\u0642\u0627\u062F\u0645",
  ],
];

const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const escapeXml = (s) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const zip = new PizZip(readFileSync(templatePath));
const originalXml = zip.file("word/document.xml").asText();
const originalHeaderXml = zip.file("word/header1.xml").asText();

let xml = originalXml;
for (const [from, to] of LINE_REPLACEMENTS) {
  xml = xml.replace(new RegExp(reEscape(from), "g"), escapeXml(to));
}
xml = xml
  .replace(/<w:pPr>/g, "<w:pPr><w:bidi/>")
  .replace(/<w:rPr>/g, "<w:rPr><w:rtl/>")
  .replace(/<w:sectPr\b([^>]*)>/g, "<w:sectPr$1><w:bidi/>");

const headerXml = originalHeaderXml.replace(
  /<wp:positionH\s+relativeFrom="column">\s*<wp:posOffset>\d+<\/wp:posOffset>\s*<\/wp:positionH>/g,
  '<wp:positionH relativeFrom="margin"><wp:align>left</wp:align></wp:positionH>'
);

zip.file("word/document.xml", xml);
zip.file("word/header1.xml", headerXml);

const doc = new Docxtemplater(zip, {
  paragraphLoop: true,
  linebreaks: true,
  delimiters: { start: "{", end: "}" },
});

doc.render({
  date: "14/07/2026",
  startDate: "07/07/2026",
  endDate: "13/07/2026",
  fullName: "\u062C\u0648\u0646 \u062F\u0648",
  jobTitle: "\u0645\u0647\u0646\u062F\u0633 \u0628\u0631\u0645\u062C\u064A\u0627\u062A",
  achievements: [
    "\u062A\u0637\u0648\u064A\u0631 \u0645\u0633\u0627\u0631 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0627\u0644\u062C\u062F\u064A\u062F \u0645\u0639 \u062F\u0639\u0645 SSO",
    "\u0625\u0635\u0644\u0627\u062D 3 \u0623\u062E\u0637\u0627\u0621 \u062D\u0631\u062C\u0629 \u0641\u064A \u0645\u0648\u062F\u064A\u0648\u0644 \u0627\u0644\u0641\u0648\u062A\u0631\u0629",
  ],
  priorities: [
    "\u0627\u0633\u062A\u0643\u0645\u0627\u0644 \u0647\u062C\u0631\u0629 \u062E\u062F\u0645\u0629 \u0627\u0644\u062A\u062D\u0644\u064A\u0644\u0627\u062A",
    "\u0625\u0639\u062F\u0627\u062F RFC \u0644\u062E\u0637 \u0623\u0646\u0627\u0628\u064A\u0628 \u0627\u0644\u0625\u0634\u0639\u0627\u0631\u0627\u062A",
  ],
});

const buf = doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" });
writeFileSync(outPath, buf);

const outZip = new PizZip(buf);
const producedXml = outZip.file("word/document.xml").asText();
const producedHeader = outZip.file("word/header1.xml").asText();

const arReportingPeriodLine = `\u0641\u062A\u0631\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0631: \u0645\u0646 ${LRM}07/07/2026${LRM} \u0625\u0644\u0649 ${LRM}13/07/2026${LRM}`;
const arDateLine = `\u0627\u0644\u062A\u0627\u0631\u064A\u062E: ${LRM}14/07/2026${LRM}`;

const assertions = [
  ["Arabic title present", producedXml.includes("\u062A\u0642\u0631\u064A\u0631 \u0623\u0633\u0628\u0648\u0639\u064A")],
  ["English title gone", !producedXml.includes("Weekly Report")],
  ["Arabic date line correct (label + LRM-wrapped date)", producedXml.includes(arDateLine)],
  [
    "Arabic reporting period uses 'min ... ila ...' + LRM around each date",
    producedXml.includes(arReportingPeriodLine),
  ],
  ["No leftover English 'Reporting Period' text", !producedXml.includes("Reporting Period")],
  ["No leftover en-dash between date placeholders", !producedXml.includes("07/07/2026 \u2013 13/07/2026")],
  ["Arabic 'Prepared by' label present", producedXml.includes("\u0625\u0639\u062F\u0627\u062F:")],
  ["Arabic achievements heading present", producedXml.includes("\u0625\u0646\u062C\u0627\u0632\u0627\u062A \u0647\u0630\u0627 \u0627\u0644\u0623\u0633\u0628\u0648\u0639")],
  ["Arabic priorities heading present", producedXml.includes("\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0627\u0644\u0642\u0627\u062F\u0645")],
  ["<w:bidi/> injected", (producedXml.match(/<w:bidi\/>/g) || []).length > 5],
  ["<w:rtl/> injected", (producedXml.match(/<w:rtl\/>/g) || []).length > 5],
  ["Section-level bidi injected", /<w:sectPr[^>]*><w:bidi\/>/.test(producedXml)],
  ["Header logo mirrored to margin/left", /<wp:positionH\s+relativeFrom="margin"><wp:align>left<\/wp:align>/.test(producedHeader)],
  ["Header original right-anchor gone", !producedHeader.includes("<wp:posOffset>5448300</wp:posOffset>")],
];

let failed = 0;
for (const [name, ok] of assertions) {
  console.log(`${ok ? "\u2705" : "\u274C"} ${name}`);
  if (!ok) failed++;
}
console.log(`Wrote ${outPath} (${buf.length} bytes)`);
if (failed) {
  console.error(`\n${failed} assertion(s) failed`);
  process.exit(1);
}
