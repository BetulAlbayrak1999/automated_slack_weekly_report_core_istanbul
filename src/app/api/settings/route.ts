import { NextResponse } from "next/server";
import { loadSettings, resetSettings, saveSettings } from "@/lib/settings";
import type { AppSettings } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KEY_PRESENCE = () => ({
  openai: Boolean(process.env.OPENAI_API_KEY),
  anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
  gemini: Boolean(process.env.GEMINI_API_KEY),
  deepseek: Boolean(process.env.DEEPSEEK_API_KEY),
});

export async function GET() {
  const settings = await loadSettings();
  return NextResponse.json({ settings, keys: KEY_PRESENCE() });
}

export async function PUT(req: Request) {
  try {
    const next = (await req.json()) as AppSettings;
    if (!next || typeof next !== "object") throw new Error("Invalid settings payload.");
    await saveSettings(next);
    const settings = await loadSettings();
    return NextResponse.json({ settings, keys: KEY_PRESENCE() });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE() {
  try {
    await resetSettings();
    const settings = await loadSettings();
    return NextResponse.json({ settings, keys: KEY_PRESENCE() });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
