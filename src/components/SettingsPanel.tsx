"use client";

import { useEffect, useState } from "react";
import type { AppSettings, LlmProvider } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  keys: {
    openai: boolean;
    anthropic: boolean;
    gemini: boolean;
    deepseek: boolean;
  };
  onSave: (next: AppSettings) => Promise<void>;
  onReset: () => Promise<void>;
}

const MODEL_SUGGESTIONS: Record<LlmProvider, string[]> = {
  openai: [ "deepseek-v4-flash", "gpt-4o", "gpt-4o-mini", "gpt-4.1", "gpt-4.1-mini", "o4-mini"],
  anthropic: [
    "claude-sonnet-4-5-20250929",
    "claude-3-5-sonnet-latest",
    "claude-3-5-haiku-latest",
    "claude-3-opus-latest",
  ],
  gemini: ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-1.5-pro-latest"],
  deepseek: [
    "deepseek-v4-flash",
    "deepseek-v4-pro",
    "deepseek-chat",
    "deepseek-reasoner",
  ],
};

const PROVIDER_LABEL: Record<LlmProvider, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic (Claude)",
  gemini: "Google Gemini",
  deepseek: "DeepSeek",
};

export function SettingsPanel({ open, onClose, settings, keys, onSave, onReset }: Props) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  if (!open) return null;

  const provider = draft.llm.provider;
  const keyPresent = keys[provider];

  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="mt-16 flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Settings</h2>
            <p className="text-xs text-gray-500">
              Configure your Slack channel and LLM provider.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-gray-500 hover:bg-gray-100"
            aria-label="Close"
          >
            {"\u2715"}
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <section>
            <label className="mb-1 block text-sm font-semibold text-gray-800">
              Slack channel
            </label>
            <input
              type="text"
              value={draft.channel}
              onChange={(e) =>
                setDraft({ ...draft, channel: e.target.value.replace(/^#/, "") })
              }
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              placeholder="attendance-and-tasks"
            />
            <p className="mt-1 text-xs text-gray-500">
              Channel name (without #) or channel ID.
            </p>
          </section>

          <section>
            <label className="mb-1 block text-sm font-semibold text-gray-800">
              LLM provider
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(PROVIDER_LABEL) as LlmProvider[]).map((p) => {
                const active = provider === p;
                const suggested = MODEL_SUGGESTIONS[p][0];
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        llm: {
                          ...draft.llm,
                          provider: p,
                          model: MODEL_SUGGESTIONS[p].includes(draft.llm.model)
                            ? draft.llm.model
                            : suggested,
                        },
                      })
                    }
                    className={`rounded-lg border p-3 text-left transition ${
                      active
                        ? "border-brand bg-brand/5 text-brand"
                        : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                    }`}
                  >
                    <div className="text-sm font-medium">{PROVIDER_LABEL[p]}</div>
                    <div className="mt-1 text-xs text-gray-500">
                      {keys[p] ? "API key detected" : "API key missing"}
                    </div>
                  </button>
                );
              })}
            </div>
            {!keyPresent && (
              <p className="mt-2 rounded-md bg-yellow-50 px-3 py-2 text-xs text-yellow-800">
                Add <code className="font-mono">{provider.toUpperCase()}_API_KEY</code>
                {" "}to your <code className="font-mono">.env.local</code> and restart the dev
                server to use this provider.
              </p>
            )}
          </section>

          <section className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-800">
                Model
              </label>
              <input
                list="model-suggestions"
                type="text"
                value={draft.llm.model}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    llm: { ...draft.llm, model: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              <datalist id="model-suggestions">
                {MODEL_SUGGESTIONS[provider].map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-800">
                Temperature: {draft.llm.temperature.toFixed(2)}
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft.llm.temperature}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    llm: { ...draft.llm, temperature: Number(e.target.value) },
                  })
                }
                className="mt-3 w-full"
              />
            </div>
          </section>

          <section>
            <label className="mb-1 block text-sm font-semibold text-gray-800">
              System prompt
            </label>
            <textarea
              value={draft.llm.systemPrompt}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  llm: { ...draft.llm, systemPrompt: e.target.value },
                })
              }
              rows={10}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-xs focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <p className="mt-1 text-xs text-gray-500">
              This prompt controls how messages are turned into achievements + priorities.
              It must instruct the model to return JSON of the form{" "}
              <code className="font-mono">{`{"achievements":[], "priorities":[]}`}</code>.
            </p>
          </section>

          {error && (
            <div className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-gray-100 px-6 py-4">
          <button
            type="button"
            disabled={resetting || saving}
            onClick={async () => {
              if (!confirm("Reset your settings to the defaults? This can't be undone.")) return;
              setResetting(true);
              setError(null);
              try {
                await onReset();
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : String(err));
              } finally {
                setResetting(false);
              }
            }}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-600 hover:border-red-300 hover:text-red-700 disabled:opacity-50"
          >
            {resetting ? "Resetting\u2026" : "Reset to default"}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || resetting}
              onClick={async () => {
                setSaving(true);
                setError(null);
                try {
                  await onSave(draft);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : String(err));
                } finally {
                  setSaving(false);
                }
              }}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving\u2026" : "Save settings"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
