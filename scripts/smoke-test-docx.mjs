// Quick smoke test: fill the template with fake data and write to smoke.docx.
// Run with:  node scripts/smoke-test-docx.mjs
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";

const templatePath = path.join(process.cwd(), "templates", "weekly-report.docx");
const outPath = path.join(process.cwd(), "smoke.docx");

const zip = new PizZip(readFileSync(templatePath));
const doc = new Docxtemplater(zip, {
  paragraphLoop: true,
  linebreaks: true,
  delimiters: { start: "{", end: "}" },
});

doc.render({
  date: "14/07/2026",
  startDate: "07/07/2026",
  endDate: "13/07/2026",
  fullName: "Jane Doe",
  jobTitle: "Software Engineer",
  achievements: [
    "Shipped the new authentication flow with SSO support",
    "Fixed 3 critical bugs in the billing module",
    "Led the weekly engineering sync and unblocked the mobile team",
  ],
  priorities: [
    "Complete the migration of the analytics service",
    "Write RFC for the notification pipeline",
    "Pair with the design team on the onboarding revamp",
  ],
});

const buf = doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" });
writeFileSync(outPath, buf);
console.log("Wrote", outPath, "(", buf.length, "bytes )");
