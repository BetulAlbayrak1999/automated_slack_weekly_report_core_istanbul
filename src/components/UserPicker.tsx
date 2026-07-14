"use client";

import { useMemo, useState } from "react";
import type { SlackUserSummary } from "@/lib/types";

interface Props {
  users: SlackUserSummary[];
  value: string | null;
  onChange: (userId: string, user: SlackUserSummary) => void;
  loading?: boolean;
}

export function UserPicker({ users, value, onChange, loading }: Props) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.realName.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q)
    );
  }, [users, query]);

  const selected = users.find((u) => u.id === value) || null;

  return (
    <div className="space-y-2">
      <label className="block text-sm font-semibold text-gray-800">
        Slack user
      </label>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={loading ? "Loading users\u2026" : "Search by name, handle, or title"}
        disabled={loading}
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
      />
      <div className="max-h-72 overflow-y-auto rounded-lg border border-gray-200 bg-white">
        {filtered.length === 0 && (
          <div className="p-4 text-sm text-gray-500">No users match your search.</div>
        )}
        {filtered.map((u) => {
          const isActive = value === u.id;
          return (
            <button
              key={u.id}
              type="button"
              onClick={() => onChange(u.id, u)}
              className={`flex w-full items-center gap-3 border-b border-gray-100 px-3 py-2 text-left transition last:border-b-0 hover:bg-gray-50 ${
                isActive ? "bg-brand/5" : ""
              }`}
            >
              {u.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={u.avatar}
                  alt=""
                  className="h-8 w-8 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
                  {u.displayName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-gray-900">
                  {u.displayName}
                </div>
                <div className="truncate text-xs text-gray-500">
                  {u.title ? `${u.title} \u00b7 ` : ""}@{u.name}
                </div>
              </div>
              {isActive && (
                <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-medium text-white">
                  selected
                </span>
              )}
            </button>
          );
        })}
      </div>
      {selected && (
        <p className="text-xs text-gray-500">
          Selected: <span className="font-medium text-gray-800">{selected.displayName}</span>
          {selected.title ? ` \u2014 ${selected.title}` : ""}
        </p>
      )}
    </div>
  );
}
