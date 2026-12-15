import { createServerSupabaseClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const ADMIN_ROLES = ["superadmin", "admin"];

export async function GET() {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No auth" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !ADMIN_ROLES.includes(profile.role))
    return NextResponse.json({ error: "No access" }, { status: 403 });

  const { data: logs } = await supabase
    .from("login_logs")
    .select("*")
    .order("logged_in_at", { ascending: false })
    .limit(200);

  return NextResponse.json({ logs: logs || [] });
}

export async function DELETE(request: Request) {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No auth" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !ADMIN_ROLES.includes(profile.role))
    return NextResponse.json({ error: "No access" }, { status: 403 });

  const { ids } = await request.json();

  if (ids === "all") {
    await supabase.from("login_logs").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  } else if (Array.isArray(ids) && ids.length > 0) {
    await supabase.from("login_logs").delete().in("id", ids);
  } else {
    return NextResponse.json({ error: "Invalid ids" }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
