"use client";

import { format, subDays } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CoreLogo } from "@/components/CoreLogo";
import { DateRangePicker } from "@/components/DateRangePicker";
import { MessagePreview } from "@/components/MessagePreview";
import { ReportPreview } from "@/components/ReportPreview";
import { SettingsPanel } from "@/components/SettingsPanel";
import { UserPicker } from "@/components/UserPicker";
import { createClient } from "@/lib/supabase/client";
import type {
  AppSettings,
  SlackMessageSummary,
  SlackUserSummary,
} from "@/lib/types";

type KeysPresence = {
  openai: boolean;
  anthropic: boolean;
  gemini: boolean;
  deepseek: boolean;
};

interface GeneratedReport {
  fullName: string;
  jobTitle: string;
  date: string;
  startDate: string;
  endDate: string;
  achievements: string[];
  priorities: string[];
  language: "en" | "ar";
  files: {
    docx?: { filename: string; base64: string };
  };
}

function isoDate(d: Date) {
  return format(d, "yyyy-MM-dd");
}

function toDateTimeIsoRange(startDate: string, endDate: string) {
  return {
    startIso: new Date(`${startDate}T00:00:00`).toISOString(),
    endIso: new Date(`${endDate}T23:59:59.999`).toISOString(),
  };
}

function downloadBase64(filename: string, base64: string, mime: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function AppPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [users, setUsers] = useState<SlackUserSummary[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState<SlackUserSummary | null>(null);
  const [fullName, setFullName] = useState("");
  const [jobTitle, setJobTitle] = useState("");

  const [startDate, setStartDate] = useState(isoDate(subDays(new Date(), 6)));
  const [endDate, setEndDate] = useState(isoDate(new Date()));

  const [messages, setMessages] = useState<SlackMessageSummary[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [keys, setKeys] = useState<KeysPresence>({
    openai: false,
    anthropic: false,
    gemini: false,
    deepseek: false,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [report, setReport] = useState<GeneratedReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsersAndSettings = async () => {
    setUsersLoading(true);
    setError(null);
    try {
      const [uRes, sRes] = await Promise.all([
        fetch("/api/users").then((r) => r.json()),
        fetch("/api/settings").then((r) => r.json()),
      ]);
      if (uRes.error) throw new Error(uRes.error);
      setUsers(uRes.users);
      setSettings(sRes.settings);
      setKeys(sRes.keys);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    loadUsersAndSettings();
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUserEmail(data.user?.email ?? null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const activeChannel = settings?.channel ?? "attendance-and-tasks";

  const canFetchMessages = Boolean(
    selectedUser?.id && startDate && endDate && startDate <= endDate
  );
  const canGenerate = canFetchMessages && (messages.length > 0 || !messagesLoading);

  async function handleSelectUser(id: string, u: SlackUserSummary) {
    setSelectedUser(u);
    setFullName(u.realName || u.displayName);
    setJobTitle(u.title);
    setMessages([]);
    setReport(null);
  }

  async function fetchMessages() {
    if (!selectedUser) return;
    setMessagesLoading(true);
    setError(null);
    try {
      const { startIso, endIso } = toDateTimeIsoRange(startDate, endDate);
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          userId: selectedUser.id,
          startIso,
          endIso,
        }),
      }).then((r) => r.json());
      if (res.error) throw new Error(res.error);
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setMessagesLoading(false);
    }
  }

  async function generateReport() {
    if (!selectedUser) return;
    setGenerating(true);
    setError(null);
    setReport(null);
    try {
      const { startIso, endIso } = toDateTimeIsoRange(startDate, endDate);
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          userId: selectedUser.id,
          startIso,
          endIso,
          fullName,
          jobTitle,
        }),
      }).then((r) => r.json());
      if (res.error) throw new Error(res.error);
      setReport({
        fullName: res.user.fullName,
        jobTitle: res.user.jobTitle,
        date: res.period.date,
        startDate: res.period.startDate,
        endDate: res.period.endDate,
        achievements: res.sections.achievements,
        priorities: res.sections.priorities,
        language: res.language ?? "en",
        files: res.files,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGenerating(false);
    }
  }

  async function saveSettings(next: AppSettings) {
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(next),
    }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    setSettings(res.settings);
    setKeys(res.keys);
  }

  async function resetSettings() {
    const res = await fetch("/api/settings", { method: "DELETE" }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    setSettings(res.settings);
    setKeys(res.keys);
  }

  const providerBadge = useMemo(() => {
    if (!settings) return null;
    const p = settings.llm.provider;
    const ok = keys[p];
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
          ok ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            ok ? "bg-green-500" : "bg-yellow-500"
          }`}
        />
        {p} {"·"} {settings.llm.model}
      </span>
    );
  }, [settings, keys]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex shrink-0 items-center justify-center rounded-lg bg-core-ink p-2 text-core-accent"
            aria-label="Back to home"
            title="Back to home"
          >
            <CoreLogo className="h-6 w-6" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Slack Weekly Report Generator
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              Pull check-ins from{" "}
              <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs">
                #{activeChannel}
              </code>{" "}
              and generate a report in your template.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {providerBadge}
          {userEmail && (
            <span className="hidden text-xs text-gray-500 sm:inline">{userEmail}</span>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:border-brand hover:text-brand"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:border-red-300 hover:text-red-700"
          >
            Sign out
          </button>
        </div>
      </header>

      {error && (
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <div className="flex-1">
            <strong className="font-semibold">Error:</strong> {error}
          </div>
          <button
            type="button"
            onClick={loadUsersAndSettings}
            className="shrink-0 rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Retry
          </button>
        </div>
      )}

      <div className="mb-6 rounded-2xl border border-brand/15 bg-gradient-to-br from-brand/[0.07] via-core-accent/[0.06] to-core/[0.07] p-5">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-brand">
          How it works
        </h2>
        <ol className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            "Select the Slack user you're reporting for.",
            "Confirm or update their full name and job title.",
            "Choose the reporting period (or a quick preset).",
            "Click “Fetch messages” to preview what will be summarized.",
            "Click “Generate report” to build the DOCX.",
            "Download the DOCX.",
          ].map((step, i) => {
            const colors = ["bg-brand", "bg-core-accent"] as const;
            return (
              <li key={i} className="flex items-start gap-2.5">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${colors[i % colors.length]}`}
                >
                  {i + 1}
                </span>
                <span className="pt-0.5 text-sm font-bold leading-snug text-gray-800">
                  {step}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="space-y-6 rounded-2xl border border-gray-200 bg-white p-5">
          <UserPicker
            users={users}
            value={selectedUser?.id ?? null}
            onChange={handleSelectUser}
            loading={usersLoading}
          />

          {selectedUser && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">
                  Full name (for the report)
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">
                  Job title
                </label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Software Engineer"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>
          )}

          <DateRangePicker
            startDate={startDate}
            endDate={endDate}
            onChange={(s, e) => {
              setStartDate(s);
              setEndDate(e);
              setMessages([]);
              setReport(null);
            }}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canFetchMessages || messagesLoading}
              onClick={fetchMessages}
              className="rounded-lg border border-brand bg-white px-4 py-2 text-sm font-semibold text-brand transition hover:bg-brand/5 disabled:opacity-50"
            >
              {messagesLoading ? "Fetching…" : "Fetch messages"}
            </button>
            <button
              type="button"
              disabled={!canGenerate || generating}
              onClick={generateReport}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {generating ? "Generating…" : "Generate report"}
            </button>
          </div>

          <MessagePreview
            messages={messages}
            loading={messagesLoading}
            channel={activeChannel}
          />
        </section>

        <section className="space-y-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-gray-900">Report</h2>
              {report && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand">
                  {report.language === "ar" ? "Arabic (العربية)" : "English"}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-gray-500">
              This preview mirrors the DOCX that will be generated using your
              template. The report language is auto-detected from the Slack messages.
            </p>
            {report ? (
              <>
                <div className="mt-4">
                  <ReportPreview {...report} />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {report.files.docx && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadBase64(
                          report.files.docx!.filename,
                          report.files.docx!.base64,
                          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        )
                      }
                      className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
                    >
                      Download DOCX
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center text-sm text-gray-500">
                Your generated report will appear here.
              </div>
            )}
          </div>
        </section>
      </div>

      {settings && (
        <SettingsPanel
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          keys={keys}
          onSave={saveSettings}
          onReset={resetSettings}
        />
      )}
    </main>
  );
}
