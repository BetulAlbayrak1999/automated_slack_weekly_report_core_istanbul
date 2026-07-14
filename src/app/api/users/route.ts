import { NextResponse } from "next/server";
import { listUsers } from "@/lib/slack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const users = await listUsers();
    return NextResponse.json({ users });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("Can't reach slack.com") ? 502 : 500;
    console.error("[/api/users]", message);
    return NextResponse.json({ error: message }, { status });
  }
}
