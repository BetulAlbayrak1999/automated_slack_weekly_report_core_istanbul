export const SESSION_MARKER_COOKIE = "session_started_at";
const SESSION_MAX_AGE_SECONDS = 60 * 60; // 1 hour absolute session lifetime.

/**
 * Stamps the moment the user authenticated. `middleware.ts` treats an
 * authenticated Supabase session with no (or an expired) marker cookie as
 * stale and forces a re-login, giving a hard 1-hour session lifetime instead
 * of Supabase's default indefinitely-refreshing one. Call this right after
 * any client-side sign-in, sign-up, or password-reset success.
 */
export function markSessionStarted() {
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SESSION_MARKER_COOKIE}=1; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
}
