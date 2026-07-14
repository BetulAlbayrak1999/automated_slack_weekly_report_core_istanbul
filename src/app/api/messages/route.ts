import { NextResponse } from "next/server";
import { fetchUserMessages } from "@/lib/slack";
import { loadSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      userId?: string;
      startIso?: string;
      endIso?: string;
      channel?: string;
    };
    if (!body.userId || !body.startIso || !body.endIso) {
      return NextResponse.json(
        { error: "userId, startIso and endIso are required." },
        { status: 400 }
      );
    }
    const settings = await loadSettings();
    const channel = body.channel || settings.channel;
    const messages = await fetchUserMessages({
      channel,
      userId: body.userId,
      startIso: body.startIso,
      endIso: body.endIso,
    });
    return NextResponse.json({ channel, messages });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("Can't reach slack.com") ? 502 : 500;
    console.error("[/api/messages]", message);
    return NextResponse.json({ error: message }, { status });
  }
}
