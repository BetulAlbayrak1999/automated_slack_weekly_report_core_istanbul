"use client";

import { format } from "date-fns";
import type { SlackMessageSummary } from "@/lib/types";

interface Props {
  messages: SlackMessageSummary[];
  loading?: boolean;
  channel?: string;
}

export function MessagePreview({ messages, loading, channel }: Props) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">
            Slack messages preview
          </h3>
          <p className="text-xs text-gray-500">
            {channel ? `#${channel} \u00b7 ` : ""}
            {loading
              ? "Loading messages\u2026"
              : `${messages.length} message${messages.length === 1 ? "" : "s"}`}
          </p>
        </div>
      </div>
      <div className="max-h-72 overflow-y-auto">
        {!loading && messages.length === 0 && (
          <div className="p-6 text-center text-sm text-gray-500">
            No messages yet. Pick a user + date range, then click{" "}
            <span className="font-semibold text-brand">Fetch messages</span>.
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.ts}
            className="border-b border-gray-100 px-4 py-3 last:border-b-0"
          >
            <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">
              {format(new Date(m.iso), "EEE dd MMM, HH:mm")}
            </div>
            <div className="whitespace-pre-wrap break-words text-sm text-gray-800">
              {m.text || <em className="text-gray-400">(no text)</em>}
            </div>
            {m.threadReplies && m.threadReplies.length > 0 && (
              <div className="mt-2 space-y-1 border-l-2 border-gray-200 pl-3 text-xs text-gray-600">
                {m.threadReplies.map((r) => (
                  <div key={r.ts}>
                    <span className="text-gray-400">
                      {format(new Date(r.iso), "HH:mm")}
                    </span>{" "}
                    {r.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
