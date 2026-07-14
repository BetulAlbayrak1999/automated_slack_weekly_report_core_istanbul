// Confirms Puppeteer can launch a browser (system Chrome or Edge) and render a
// tiny PDF. Reads PUPPETEER_EXECUTABLE_PATH from .env.local automatically.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer";

function loadEnv() {
  const txt = readFileSync(path.join(process.cwd(), ".env.local"), "utf8");
  for (const line of txt.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const v = m[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
}
loadEnv();

const candidates = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

let executablePath;
for (const c of candidates) {
  if (existsSync(c)) {
    executablePath = c;
    break;
  }
}
console.log("Using executable:", executablePath || "(bundled)");

const browser = await puppeteer.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
  ...(executablePath ? { executablePath } : {}),
});
try {
  const page = await browser.newPage();
  await page.setContent(
    "<!doctype html><html><body><h1>Hello from Chrome</h1><p>PDF export works.</p></body></html>",
    { waitUntil: "load" }
  );
  const pdf = await page.pdf({ format: "A4", printBackground: true });
  writeFileSync("smoke-chrome.pdf", pdf);
  console.log("Wrote smoke-chrome.pdf (", pdf.length, "bytes ) - OK");
} finally {
  await browser.close();
}
