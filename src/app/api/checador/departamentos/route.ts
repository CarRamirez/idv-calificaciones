import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getEffectiveProfile } from "@/lib/impersonation";

const ADMIN_ROLES = ["superadmin", "admin", "direccion", "secretaria"];

export async function GET() {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { data: prof } = await supabase.from("profiles").select("full_name, role").eq("id", user.id).single();
  if (!prof) return NextResponse.json({ error: "Sin perfil" }, { status: 401 });
  const { effectiveProfile } = await getEffectiveProfile(user.id, prof);
  if (!ADMIN_ROLES.includes(effectiveProfile.role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const { data, error } = await supabase.from("checador_departamentos").select("*").order("nombre");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { data: prof } = await supabase.from("profiles").select("full_name, role").eq("id", user.id).single();
  if (!prof) return NextResponse.json({ error: "Sin perfil" }, { status: 401 });
  const { effectiveProfile } = await getEffectiveProfile(user.id, prof);
  if (!ADMIN_ROLES.includes(effectiveProfile.role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const { nombre } = await req.json();
  const { data, error } = await supabase.from("checador_departamentos").insert({ nombre }).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
