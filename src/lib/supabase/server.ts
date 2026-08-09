import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Auth-aware client for use in Server Components / Route Handlers. Reads and
 * writes the session cookie so `supabase.auth.getUser()` reflects the signed-in
 * visitor. Uses the public anon key — access control (including the
 * per-user `app_settings` row) comes entirely from the session plus Row
 * Level Security, never from an elevated service-role key.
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
