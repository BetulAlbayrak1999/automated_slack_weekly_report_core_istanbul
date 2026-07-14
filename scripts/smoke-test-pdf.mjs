// Smoke test: convert smoke.docx into smoke.pdf via mammoth + puppeteer.
import { readFileSync, writeFileSync } from "node:fs";
import mammoth from "mammoth";
import puppeteer from "puppeteer";

const docxPath = "smoke.docx";
const outPath = "smoke.pdf";

const buf = readFileSync(docxPath);
const { value: html } = await mammoth.convertToHtml(
  { buffer: buf },
  {
    styleMap: [
      "p[style-name='Heading 1'] => h1:fresh",
      "p[style-name='Heading 2'] => h2:fresh",
      "p[style-name='Heading 3'] => h3:fresh",
    ],
  }
);

const style = `
  @page { size: A4; margin: 24mm 20mm; }
  html, body {
    margin: 0; padding: 0;
    font-family: "Montserrat", "Segoe UI", Roboto, Arial, sans-serif;
    color: #1a1a1a;
  }
  body { font-size: 12pt; line-height: 1.5; }
  h1 { font-size: 20pt; color: #4A154B; margin: 0 0 8pt 0; font-weight: 700; }
  h1:first-of-type {
    font-size: 26pt;
    border-bottom: 2px solid #4A154B;
    padding-bottom: 6pt;
    margin-bottom: 12pt;
  }
  h2, h3 { font-size: 14pt; color: #4A154B; margin: 14pt 0 6pt 0; font-weight: 600; }
  ul { margin: 4pt 0 10pt 22pt; padding: 0; }
  li { margin: 0 0 4pt 0; }
`;

const full = `<!doctype html><html><head><meta charset="utf-8"/><style>${style}</style></head><body>${html}</body></html>`;

const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  await page.setContent(full, { waitUntil: "load" });
  const pdf = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "24mm", right: "20mm", bottom: "24mm", left: "20mm" },
  });
  writeFileSync(outPath, pdf);
  console.log("Wrote", outPath, "(", pdf.length, "bytes )");
} finally {
  await browser.close();
}
