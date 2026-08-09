import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_MARKER_COOKIE } from "@/lib/session";

const PUBLIC_PATHS = ["/", "/login", "/signup", "/forgot-password", "/reset-password"];
const PUBLIC_API_PREFIXES = ["/api/auth/"];

function isPublicPath(pathname: string) {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  return PUBLIC_API_PREFIXES.some((p) => pathname.startsWith(p));
}

/**
 * Refreshes the Supabase auth cookie on every request and gates everything
 * except the home/sign-in/sign-up/forgot-password/reset-password pages (and
 * the /api/auth/* routes) behind a session. Must run for both page and API
 * routes since the API routes are the ones that actually touch
 * Slack/LLM/Supabase on the user's behalf.
 *
 * Sessions also get a hard 1-hour lifetime: Supabase's own refresh token
 * would otherwise keep a session alive indefinitely. `session.ts`'s
 * `markSessionStarted()` stamps a `session_started_at` cookie (Max-Age=1h) on
 * every successful sign-in; once that cookie disappears we treat the
 * Supabase session as stale and force a real re-login even though the
 * refresh token itself is technically still valid.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected = !isPublicPath(pathname);

  if (isProtected) {
    const sessionExpired = Boolean(user) && !request.cookies.get(SESSION_MARKER_COOKIE);

    if (!user || sessionExpired) {
      if (sessionExpired) await supabase.auth.signOut();

      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
      }
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      if (sessionExpired) loginUrl.searchParams.set("expired", "1");
      return NextResponse.redirect(loginUrl);
    }
  }

  if (user && (pathname === "/login" || pathname === "/signup")) {
    return NextResponse.redirect(new URL("/app", request.url));
  }

  return response;
}
