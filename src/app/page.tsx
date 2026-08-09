import Link from "next/link";
import { CoreLogo } from "@/components/CoreLogo";
import { createClient } from "@/lib/supabase/server";

const HERO_GRADIENT =
  "linear-gradient(135deg, #050505, #120814 16%, #24102f, #3b1451, #34121f 76%, #080808)";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main
      className="relative min-h-screen overflow-hidden text-white"
      style={{ background: HERO_GRADIENT }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-core opacity-25 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-[-8rem] right-[-6rem] h-[26rem] w-[26rem] rounded-full bg-core-accent opacity-[0.12] blur-3xl"
      />

      <div className="relative mx-auto flex min-h-screen max-w-5xl flex-col px-6">
        <nav className="flex items-center justify-between py-6">
          <div className="flex items-center gap-2.5">
            <CoreLogo className="h-8 w-8 text-core-accent" />
            <span className="font-display text-lg font-semibold tracking-wide">
              Core Istanbul
            </span>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link
                href="/app"
                className="rounded-lg bg-core-accent px-4 py-2 text-sm font-semibold text-core-ink transition hover:opacity-90"
              >
                Open app
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-4 py-2 text-sm font-medium text-white/80 transition hover:text-white"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-lg bg-core-accent px-4 py-2 text-sm font-semibold text-core-ink transition hover:opacity-90"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </nav>

        <section className="flex flex-1 flex-col items-start justify-center py-16">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium tracking-wide text-white/70">
            Internal tool · Core Istanbul
          </span>
          <h1 className="mt-6 max-w-2xl font-display text-4xl font-bold leading-tight sm:text-5xl">
            Turn Slack check-ins into a polished weekly report.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-white/70">
            Pull a teammate&rsquo;s check-in / check-out messages from Slack,
            summarize them with the LLM of your choice, and export a
            template-faithful DOCX &mdash; in English or Arabic.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {user ? (
              <Link
                href="/app"
                className="rounded-lg bg-core-accent px-5 py-3 text-sm font-semibold text-core-ink shadow-lg shadow-core-accent/20 transition hover:opacity-90"
              >
                Open app
              </Link>
            ) : (
              <>
                <Link
                  href="/signup"
                  className="rounded-lg bg-core-accent px-5 py-3 text-sm font-semibold text-core-ink shadow-lg shadow-core-accent/20 transition hover:opacity-90"
                >
                  Get started
                </Link>
                <Link
                  href="/login"
                  className="rounded-lg border border-white/20 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>

          <dl className="mt-16 grid w-full max-w-2xl grid-cols-1 gap-6 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-core-accent">
                Source
              </dt>
              <dd className="mt-1 text-sm text-white/70">
                Slack check-in / check-out history
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-core-accent">
                LLM
              </dt>
              <dd className="mt-1 text-sm text-white/70">
                OpenAI, Anthropic, Gemini, or DeepSeek
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-core-accent">
                Output
              </dt>
              <dd className="mt-1 text-sm text-white/70">
                Template-faithful DOCX, English or Arabic
              </dd>
            </div>
          </dl>
        </section>

        <footer className="border-t border-white/10 py-6 text-xs text-white/40">
          © {new Date().getFullYear()} Core Istanbul
        </footer>
      </div>
    </main>
  );
}
