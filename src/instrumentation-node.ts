// Node.js-only initialization. Loaded lazily by `instrumentation.ts` when the
// server runtime is Node.js, so webpack never tries to resolve `node:dns` for
// the edge runtime.
import dns from "node:dns";
import { warmupDocxTemplate } from "./lib/docx";
import { warmupPdfBrowser } from "./lib/pdf";

// Node 17+ defaults DNS lookup order to "verbatim", which uses whatever order
// the OS returns. On some VPN / dual-stack setups the OS returns an IPv6
// address first that isn't actually routable, causing intermittent
// ENOTFOUND / ETIMEDOUT when calling api.slack.com or api.deepseek.com.
// Forcing IPv4 first fixes those blips without breaking IPv6-only environments
// (getaddrinfo will still try IPv6 as a fallback).
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Older Node versions may not support it; safe to ignore.
}

// Kick off both slow one-time initializations in parallel as soon as the
// server process boots, so the first user-triggered report doesn't pay for
// them. Errors here are swallowed on purpose \u2014 they'll surface again with
// a useful message when a real request comes in.
warmupDocxTemplate().catch((err) =>
  console.warn("[startup] template warmup failed:", err?.message ?? err)
);
warmupPdfBrowser();
