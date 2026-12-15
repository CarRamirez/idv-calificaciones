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
  const fecha_inicio = searchParams.get("desde");
  const fecha_fin = searchParams.get("hasta");
  const empleado_id = searchParams.get("empleado");
  const page = parseInt(searchParams.get("page") || "0");
  const pageSize = 100;

  let query = supabase
    .from("checador_registros")
    .select("*, checador_empleados(full_name, numero_empleado, checador_departamentos(nombre))", { count: "exact" })
    .order("fecha", { ascending: false }).order("hora", { ascending: false })
    .range(page * pageSize, (page + 1) * pageSize - 1);

  if (fecha_inicio) query = query.gte("fecha", fecha_inicio);
  if (fecha_fin) query = query.lte("fecha", fecha_fin);
  if (empleado_id) query = query.eq("empleado_id", empleado_id);

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data, count, page, pageSize });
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
  body.es_manual = true;
  body.registrado_por = user.id;

  const { data, error } = await supabase
    .from("checador_registros")
    .insert(body)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
