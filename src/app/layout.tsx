import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Slack Weekly Report Generator · Core Istanbul",
  description:
    "Turn a team member's Slack check-ins from #attendance-and-tasks into a weekly status report.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
