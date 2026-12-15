import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getEffectiveProfile } from "@/lib/impersonation";

const ADMIN_ROLES = ["superadmin", "admin", "direccion", "secretaria"];

// POST: Recibe eventos del bridge Hikvision y los inserta en checador_registros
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
  const { eventos } = body;

  if (!Array.isArray(eventos) || eventos.length === 0) {
    return NextResponse.json({ error: "No hay eventos" }, { status: 400 });
  }

  // Obtener mapa de empleados por hikvision_employee_id
  const { data: empleados } = await supabase
    .from("checador_empleados")
    .select("id, hikvision_employee_id");

  const empMap = new Map<string, string>();
  if (empleados) {
    for (const e of empleados) {
      if (e.hikvision_employee_id) empMap.set(e.hikvision_employee_id, e.id);
    }
  }

  const registros: Array<{
    empleado_id: string;
    fecha: string;
    hora: string;
    tipo: string;
    origen: string;
    metodo: string;
  }> = [];

  const skipped: string[] = [];

  for (const ev of eventos) {
    const hikId = ev.employeeNoString || ev.employeeNo?.toString();
    if (!hikId || !empMap.has(hikId)) {
      skipped.push(hikId || "unknown");
      continue;
    }

    // Parsear la fecha/hora del evento
    const time = ev.time || "";
    const dateMatch = time.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/);
    if (!dateMatch) {
      skipped.push(`bad-time:${hikId}`);
      continue;
    }

    registros.push({
      empleado_id: empMap.get(hikId)!,
      fecha: dateMatch[1],
      hora: dateMatch[2],
      tipo: "entrada", // Se puede mejorar con lógica de entrada/salida
      origen: "dispositivo",
      metodo: ev.currentVerifyMode || "huella",
    });
  }

  if (registros.length === 0) {
    return NextResponse.json({ insertados: 0, omitidos: skipped.length, skipped });
  }

  // Insertar en lotes de 500 para evitar límites
  let insertados = 0;
  const batchSize = 500;
  for (let i = 0; i < registros.length; i += batchSize) {
    const batch = registros.slice(i, i + batchSize);
    const { error, data } = await supabase
      .from("checador_registros")
      .upsert(batch, { onConflict: "empleado_id,fecha,hora" })
      .select("id");

    if (error) {
      return NextResponse.json({ 
        error: error.message, 
        insertados, 
        total: registros.length 
      }, { status: 500 });
    }
    insertados += data?.length || 0;
  }

  // Log de sync
  await supabase.from("checador_sync_log").insert({
    tipo: "manual",
    registros_nuevos: insertados,
    registros_actualizados: 0,
    estado: "completado",
    detalles: { total_eventos: eventos.length, insertados, omitidos: skipped.length },
  });

  return NextResponse.json({ insertados, omitidos: skipped.length, total: eventos.length });
}

// GET: Obtener estado del último sync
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

  const { data } = await supabase
    .from("checador_sync_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(10);

  return NextResponse.json(data || []);
}
