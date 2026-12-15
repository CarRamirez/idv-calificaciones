import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getEffectiveProfile } from "@/lib/impersonation";

const ADMIN_ROLES = ["superadmin", "admin", "direccion", "secretaria"];

export async function GET(req: NextRequest) {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { data: prof } = await supabase.from("profiles").select("full_name, role").eq("id", user.id).single();
  if (!prof) return NextResponse.json({ error: "Sin perfil" }, { status: 401 });
  const { effectiveProfile } = await getEffectiveProfile(user.id, prof);
  if (!ADMIN_ROLES.includes(effectiveProfile.role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "activo";
  const departamento = searchParams.get("departamento");
  const search = searchParams.get("q");

  let query = supabase
    .from("checador_empleados")
    .select("*, checador_departamentos(nombre), checador_horarios(nombre, hora_entrada, hora_salida)")
    .order("full_name");

  if (status !== "todos") query = query.eq("status", status);
  if (departamento) query = query.eq("departamento_id", departamento);
  if (search) query = query.ilike("full_name", `%${search}%`);

  const { data, error } = await query;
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

  const body = await req.json();
  const { data, error } = await supabase
    .from("checador_empleados")
    .insert(body)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function PUT(req: NextRequest) {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { data: prof } = await supabase.from("profiles").select("full_name, role").eq("id", user.id).single();
  if (!prof) return NextResponse.json({ error: "Sin perfil" }, { status: 401 });
  const { effectiveProfile } = await getEffectiveProfile(user.id, prof);
  if (!ADMIN_ROLES.includes(effectiveProfile.role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json();
  const { id, ...updates } = body;
  updates.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from("checador_empleados")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
