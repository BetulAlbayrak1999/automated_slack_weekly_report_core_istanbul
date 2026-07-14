// Runs once per Next.js server process, before any route handlers.
// See: https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
//
// We keep this file tiny and route the Node.js-only setup to a sibling module
// so webpack doesn't try to bundle `node:*` builtins for the edge runtime.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
