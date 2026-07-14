"use client";

import { getReportLabels, isRtl, type ReportLanguage } from "@/lib/language";

interface Props {
  fullName: string;
  jobTitle: string;
  date: string;
  startDate: string;
  endDate: string;
  achievements: string[];
  priorities: string[];
  language: ReportLanguage;
}

export function ReportPreview(props: Props) {
  const labels = getReportLabels(props.language);
  const rtl = isRtl(props.language);

  const rangeSeparator = " \u2013 ";

  return (
    <div
      className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
      dir={rtl ? "rtl" : "ltr"}
      lang={props.language}
      style={rtl ? { fontFamily: "'Cairo', 'Segoe UI', Tahoma, sans-serif" } : undefined}
    >
      <h1 className="text-2xl font-bold text-brand">{labels.title}</h1>
      <div className="mt-2 space-y-1 text-sm text-gray-800">
        <p>
          <span className="font-semibold">{labels.date}</span> {props.date}
        </p>
        <p>
          <span className="font-semibold">{labels.reportingPeriod}</span>
          {" "}
          {props.startDate}
          {rangeSeparator}
          {props.endDate}
        </p>
        <p>
          <span className="font-semibold">{labels.preparedBy}</span>{" "}
          {props.fullName}
          {props.jobTitle ? `, ${props.jobTitle}` : ""}
        </p>
      </div>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-brand">{labels.achievements}</h2>
        {props.achievements.length > 0 ? (
          <ul
            className={`mt-2 list-disc space-y-1 text-sm text-gray-800 ${
              rtl ? "pr-6" : "pl-6"
            }`}
          >
            {props.achievements.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-gray-500">No achievements generated yet.</p>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-brand">{labels.priorities}</h2>
        {props.priorities.length > 0 ? (
          <ul
            className={`mt-2 list-disc space-y-1 text-sm text-gray-800 ${
              rtl ? "pr-6" : "pl-6"
            }`}
          >
            {props.priorities.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-gray-500">No priorities generated yet.</p>
        )}
      </section>
    </div>
  );
}
