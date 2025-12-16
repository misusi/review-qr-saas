import { NextResponse } from "next/server";
import { supabaseService } from "@/lib/supabase/server";
import { sendFeedbackEmail } from "@/lib/resend";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const { slug, message, email, hp } = body as {
    slug: string;
    message: string;
    email?: string;
    hp?: string; // honeypot
  };

  // basic spam trap
  if (hp) return NextResponse.json({ ok: true });

  if (!slug || !message || message.trim().length < 3) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const db = supabaseService();

  // get org + private contact email
  const { data: org } = await db
    .from("organizations")
    .select("id,name")
    .eq("slug", slug)
    .maybeSingle();

  if (!org) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: priv } = await db
    .from("organization_private")
    .select("contact_email")
    .eq("org_id", org.id)
    .maybeSingle();

  // store feedback + event
  await db.from("feedback").insert([{ org_id: org.id, message, email: email || null }]);
  await db.from("events").insert([{ org_id: org.id, type: "feedback_submit" }]);

  if (priv?.contact_email) {
    await sendFeedbackEmail({
      to: priv.contact_email,
      orgName: org.name,
      message,
      fromEmail: email || null,
    });
  }

  return NextResponse.json({ ok: true });
}

