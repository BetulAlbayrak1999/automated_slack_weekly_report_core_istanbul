// Verifies that Next.js will actually see the same PUPPETEER_EXECUTABLE_PATH
// value we wrote into .env.local (backslashes + spaces can trip dotenv parsers).
// Also confirms the file it points to exists.
import { existsSync } from "node:fs";
import nextEnv from "@next/env";

const { combinedEnv } = nextEnv.loadEnvConfig(process.cwd());

const key = "PUPPETEER_EXECUTABLE_PATH";
const val = combinedEnv[key];
console.log(`${key} =`, JSON.stringify(val));
if (!val) {
  console.error("NOT SET in .env.local (as loaded by Next.js).");
  process.exit(1);
}
if (existsSync(val)) {
  console.log("File exists: OK");
} else {
  console.error("File does NOT exist at that path.");
  process.exit(2);
}
