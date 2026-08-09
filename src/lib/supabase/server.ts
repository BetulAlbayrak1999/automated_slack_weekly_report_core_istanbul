import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * Auth-aware client for use in Server Components / Route Handlers. Reads and
 * writes the session cookie so `supabase.auth.getUser()` reflects the signed-in
 * visitor. Uses the public anon key — access control comes from the session,
 * not from elevated privileges.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component with no request/response to write
            // to. Safe to ignore as long as middleware also refreshes the
            // session (see middleware.ts).
          }
        },
      },
    }
  );
}

/**
 * Privileged client for app-wide config (the `app_settings` table) that isn't
 * owned by any one user. Bypasses Row Level Security via the service role
 * key, so it must only ever be imported from server-only code (never a
 * client component) and the key must never be prefixed NEXT_PUBLIC_.
 */
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}
