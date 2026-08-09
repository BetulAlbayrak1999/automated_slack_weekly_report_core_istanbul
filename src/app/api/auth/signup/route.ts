import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SignupBody {
  email: string;
  password: string;
  inviteCode: string;
  fullName?: string;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as SignupBody | null;

  if (!body?.email || !body?.password || !body?.inviteCode) {
    return NextResponse.json(
      { error: "Email, password, and invite code are all required." },
      { status: 400 }
    );
  }

  const expectedCode = process.env.SIGNUP_CODE;
  if (!expectedCode) {
    return NextResponse.json(
      { error: "Sign-up is not configured. Ask an admin to set SIGNUP_CODE." },
      { status: 503 }
    );
  }
  if (body.inviteCode.trim() !== expectedCode) {
    return NextResponse.json({ error: "Invalid invite code." }, { status: 403 });
  }

  if (body.password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: body.email.trim(),
    password: body.password,
    options: body.fullName ? { data: { full_name: body.fullName.trim() } } : undefined,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    needsEmailConfirmation: !data.session,
  });
}
