"use client";

import { addDays, endOfWeek, format, startOfWeek, subDays } from "date-fns";

interface Props {
  startDate: string; // yyyy-mm-dd
  endDate: string;
  onChange: (start: string, end: string) => void;
}

function toIsoDate(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

export function DateRangePicker({ startDate, endDate, onChange }: Props) {
  const presets = [
    {
      label: "This week",
      apply: () => {
        const now = new Date();
        onChange(
          toIsoDate(startOfWeek(now, { weekStartsOn: 1 })),
          toIsoDate(endOfWeek(now, { weekStartsOn: 1 }))
        );
      },
    },
    {
      label: "Last week",
      apply: () => {
        const now = subDays(new Date(), 7);
        onChange(
          toIsoDate(startOfWeek(now, { weekStartsOn: 1 })),
          toIsoDate(endOfWeek(now, { weekStartsOn: 1 }))
        );
      },
    },
    {
      label: "Last 7 days",
      apply: () => {
        const now = new Date();
        onChange(toIsoDate(subDays(now, 6)), toIsoDate(now));
      },
    },
    {
      label: "Last 14 days",
      apply: () => {
        const now = new Date();
        onChange(toIsoDate(subDays(now, 13)), toIsoDate(now));
      },
    },
    {
      label: "Last 30 days",
      apply: () => {
        const now = new Date();
        onChange(toIsoDate(subDays(now, 29)), toIsoDate(now));
      },
    },
  ];

  return (
    <div className="space-y-2">
      <label className="block text-sm font-semibold text-gray-800">
        Reporting period
      </label>
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={p.apply}
            className="rounded-full border border-gray-300 bg-white px-3 py-1 text-xs font-medium text-gray-700 transition hover:border-brand hover:text-brand"
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-medium text-gray-600">
          From
          <input
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={(e) => onChange(e.target.value, endDate)}
            className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </label>
        <label className="text-xs font-medium text-gray-600">
          To
          <input
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => onChange(startDate, e.target.value)}
            className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </label>
      </div>
      {startDate && endDate && (
        <p className="text-xs text-gray-500">
          {format(new Date(startDate), "EEE, dd MMM yyyy")}
          <span className="mx-1">{"\u2192"}</span>
          {format(new Date(endDate), "EEE, dd MMM yyyy")}
        </p>
      )}
    </div>
  );
}
