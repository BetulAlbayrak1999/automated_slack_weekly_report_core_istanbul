"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthShell } from "@/components/AuthShell";
import { markSessionStarted } from "@/lib/session";

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, inviteCode, fullName }),
      }).then((r) => r.json());
      if (res.error) throw new Error(res.error);

      if (res.needsEmailConfirmation) {
        setNeedsEmailConfirmation(true);
        return;
      }

      // The signup route already set the session cookie on this response, so
      // the browser is authenticated as soon as this fetch resolves. A full
      // navigation (rather than a client-side router.push) is what makes
      // Chrome/Firefox/Safari reliably offer to save the password just used.
      markSessionStarted();
      window.location.href = "/app";
      return;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  }

  if (needsEmailConfirmation) {
    return (
      <AuthShell
        eyebrow="Almost there"
        title="Check your email"
        subtitle="One more step before you can sign in."
        backHref="/login"
        backLabel="Back to sign in"
      >
        <p className="text-sm text-gray-600">
          We sent a confirmation link to <strong>{email}</strong>. Click it, then{" "}
          <Link href="/login" className="font-semibold text-core hover:underline">
            sign in
          </Link>
          .
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow="Get started"
      title="Create an account"
      subtitle="You'll need an invite code from your admin."
      backHref="/"
      backLabel="Back to home"
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-core hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Full name</label>
          <input
            type="text"
            required
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-core focus:outline-none focus:ring-2 focus:ring-core/20"
            placeholder="Jane Doe"
          />
        </div>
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
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Password</label>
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
            Invite code
          </label>
          <input
            type="text"
            required
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm tracking-wide focus:border-core focus:outline-none focus:ring-2 focus:ring-core/20"
            placeholder="Given to you by your admin"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-core px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
