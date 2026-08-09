import type { ReactNode } from "react";

interface Props {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Shared two-pane shell for /login and /signup: a branded gradient panel on
 * the left (hidden on small screens) and a white form card on the right.
 */
export function AuthShell({ eyebrow, title, subtitle, children, footer }: Props) {
  return (
    <main className="relative flex min-h-screen items-stretch overflow-hidden bg-[#f6f7fb]">
      <div className="relative hidden w-[42%] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#4A154B] via-[#3a1040] to-[#1c0a24] p-12 text-white lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#36C5F0] opacity-20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-[-6rem] right-[-6rem] h-80 w-80 rounded-full bg-[#ECB22E] opacity-10 blur-3xl"
        />

        <div className="relative">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium tracking-wide text-white/80">
            Weekly Report Generator
          </div>
          <h1 className="mt-8 text-3xl font-bold leading-tight">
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

      <div className="flex w-full flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center lg:text-left">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand/70">
              {eyebrow}
            </span>
            <h2 className="mt-1 text-2xl font-bold text-gray-900">{title}</h2>
            <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            {children}
          </div>

          {footer && <div className="mt-6 text-center text-sm text-gray-500">{footer}</div>}
        </div>
      </div>
    </main>
  );
}
