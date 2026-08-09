"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthShell } from "@/components/AuthShell";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [checking, setChecking] = useState(true);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let settled = false;

    // Clicking the emailed link lands here with a `code` in the URL; the
    // browser client's PKCE flow auto-exchanges it for a session and fires
    // PASSWORD_RECOVERY. getSession() below is a fallback for the (rare)
    // case where that already happened before this listener attached.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        settled = true;
        setReady(true);
        setChecking(false);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (!settled && data.session) {
        settled = true;
        setReady(true);
        setChecking(false);
      }
    });

    const timeout = setTimeout(() => {
      if (!settled) setChecking(false);
    }, 3000);

    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      // The recovery link left us signed in, but we deliberately don't carry
      // that session forward - sign out and send the user to the home page
      // so they consciously sign back in with the new password, rather than
      // silently dropping them into the app.
      await supabase.auth.signOut();
      setDone(true);
      setTimeout(() => {
        window.location.href = "/";
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <AuthShell
        eyebrow="Reset password"
        title="One moment…"
        subtitle="Verifying your reset link."
        backHref="/login"
        backLabel="Back to sign in"
      >
        <p className="text-sm text-gray-500">This should only take a second.</p>
      </AuthShell>
    );
  }

  if (!ready) {
    return (
      <AuthShell
        eyebrow="Reset password"
        title="Link expired or invalid"
        subtitle="This password reset link is no longer valid."
        backHref="/login"
        backLabel="Back to sign in"
      >
        <p className="text-sm text-gray-600">
          Reset links only work once and expire after a while. Request a new
          one from{" "}
          <Link
            href="/forgot-password"
            className="font-semibold text-core hover:underline"
          >
            the forgot-password page
          </Link>
          .
        </p>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell
        eyebrow="Reset password"
        title="Password updated"
        subtitle="Taking you to the home page to sign in…"
        backHref="/login"
        backLabel="Back to sign in"
      >
        <p className="text-sm text-gray-600">You&rsquo;re all set.</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow="Reset password"
      title="Choose a new password"
      subtitle="Make it at least 8 characters."
      backHref="/login"
      backLabel="Back to sign in"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            New password
          </label>
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-core focus:outline-none focus:ring-2 focus:ring-core/20"
            placeholder="At least 8 characters"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Confirm password
          </label>
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-core focus:outline-none focus:ring-2 focus:ring-core/20"
            placeholder="Repeat password"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-core px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Updating…" : "Update password"}
        </button>
      </form>
    </AuthShell>
  );
}
