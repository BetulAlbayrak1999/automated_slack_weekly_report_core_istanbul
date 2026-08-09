import Link from "next/link";
import type { ReactNode } from "react";
import { CoreLogo } from "./CoreLogo";

interface Props {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Where the "Back" link at the top of the form should go. */
  backHref?: string;
  backLabel?: string;
}

const HERO_GRADIENT =
  "linear-gradient(135deg, #050505, #120814 16%, #24102f, #3b1451, #34121f 76%, #080808)";

/**
 * Shared two-pane shell for /login, /signup, /forgot-password and
 * /reset-password: a Core Istanbul-branded gradient panel on the left
 * (hidden on small screens) and a white form card on the right.
 */
export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
  backHref = "/",
  backLabel = "Back",
}: Props) {
  return (
    <main className="relative flex min-h-screen items-stretch bg-[#f6f7fb]">
      <div
        className="relative hidden w-[42%] flex-col justify-between overflow-hidden p-12 text-white lg:flex"
        style={{ background: HERO_GRADIENT }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-core opacity-25 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-[-6rem] right-[-6rem] h-80 w-80 rounded-full bg-core-accent opacity-[0.12] blur-3xl"
        />

        <div className="relative">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <CoreLogo className="h-7 w-7 text-core-accent" />
            <span className="font-display text-base font-semibold tracking-wide">
              Core Istanbul
            </span>
          </Link>
          <h1 className="mt-10 font-display text-3xl font-bold leading-tight">
            Turn Slack check-ins into
            <br />a polished weekly report.
          </h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/70">
            Pull a teammate&rsquo;s check-in / check-out messages, summarize them
            with your LLM of choice, and export a template-faithful DOCX &mdash;
            in English or Arabic.
          </p>
        </div>

        <div className="relative flex items-center gap-4 text-xs text-white/50">
          <span>Slack</span>
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span>OpenAI / Anthropic / Gemini / DeepSeek</span>
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span>DOCX</span>
        </div>
      </div>

      <div className="flex w-full flex-1 items-start justify-center overflow-y-auto px-6 py-6">
        <div className="w-full max-w-sm">
          <div className="mb-4 flex items-center justify-between">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition hover:text-core"
            >
              <span aria-hidden>←</span> {backLabel}
            </Link>
            <Link href="/" className="text-core lg:hidden" aria-label="Core Istanbul home">
              <CoreLogo className="h-5 w-5" />
            </Link>
          </div>

          <div className="mb-5 text-center lg:text-left">
            <span className="text-xs font-semibold uppercase tracking-wider text-core/70">
              {eyebrow}
            </span>
            <h2 className="mt-1 text-2xl font-bold text-gray-900">{title}</h2>
            <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            {children}
          </div>

          {footer && <div className="mt-5 text-center text-sm text-gray-500">{footer}</div>}
        </div>
      </div>
    </main>
  );
}
