"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthShell } from "@/components/AuthShell";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      // Supabase's own API never reveals whether the email is registered
      // (it silently no-ops for unknown addresses), so any error we DO get
      // back here is an operational one (rate limit, misconfigured redirect
      // URL, etc.) worth surfacing rather than hiding.
      if (error) throw error;
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <AuthShell
        eyebrow="Check your email"
        title="Reset link sent"
        subtitle="If an account exists for that address, you'll get an email shortly."
        backHref="/login"
        backLabel="Back to sign in"
      >
        <p className="text-sm text-gray-600">
          Click the link in the email to choose a new password. It'll bring you
          back here to finish resetting it.
        </p>
        <p className="mt-3 text-xs text-gray-500">
          Don&rsquo;t see it? Check spam, or wait a few minutes and try again —
          reset emails are rate-limited.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow="Reset password"
      title="Forgot your password?"
      subtitle="Enter your email and we'll send you a reset link."
      backHref="/login"
      backLabel="Back to sign in"
      footer={
        <Link href="/login" className="font-semibold text-core hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
            {error.toLowerCase().includes("rate limit") && (
              <p className="mt-1 text-red-700">
                Too many reset emails were requested recently. Wait a bit and
                try again, or ask an admin to configure a custom email
                provider for this Supabase project.
              </p>
            )}
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Email</label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-core focus:outline-none focus:ring-2 focus:ring-core/20"
            placeholder="you@company.com"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-core px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Sending…" : "Send reset link"}
        </button>
      </form>
    </AuthShell>
  );
}
