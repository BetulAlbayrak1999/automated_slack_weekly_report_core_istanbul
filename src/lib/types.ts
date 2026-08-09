export type LlmProvider = "openai" | "anthropic" | "gemini" | "deepseek";

export interface LlmSettings {
  provider: LlmProvider;
  model: string;
  temperature: number;
  systemPrompt: string;
}

export interface AppSettings {
  channel: string;
  llm: LlmSettings;
}

export interface SlackUserSummary {
  id: string;
  name: string;
  realName: string;
  displayName: string;
  title: string;
  avatar: string;
  isBot: boolean;
  deleted: boolean;
}

export interface SlackMessageSummary {
  ts: string;
  iso: string;
  userId: string;
  userName: string;
  text: string;
  threadReplies?: SlackMessageSummary[];
  /** Internal: set while fetching, stripped before the list is returned. */
  threadTs?: string;
}

export interface ReportPayload {
  fullName: string;
  jobTitle: string;
  date: string;
  startDate: string;
  endDate: string;
  achievements: string[];
  priorities: string[];
  language: "en" | "ar";
}
