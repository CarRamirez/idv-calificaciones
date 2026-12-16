import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { fetchHikvisionEvents, testHikvisionConnection } from "@/lib/hikvision";

const ADMIN_ROLES = ["superadmin", "admin", "direccion", "secretaria"];

/** POST: Sync events from Hikvision for a date range */
export async function POST(req: Request) {
  try {
    const supabase = createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!profile || !ADMIN_ROLES.includes(profile.role)) {
      return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
    }

    const body = await req.json();
    const { startDate, endDate } = body;

    if (!startDate || !endDate) {
      return NextResponse.json({ error: "startDate y endDate son requeridos" }, { status: 400 });
    }

    // Fetch events from Hikvision
    const result = await fetchHikvisionEvents(startDate, endDate);

    if (!result.success) {
      await supabase.from("checador_sync_log").insert({
        tipo: "hikvision_direct",
        registros_nuevos: 0,
        registros_duplicados: 0,
        errores: 1,
        detalles: { error: result.error, startDate, endDate },
      });

      return NextResponse.json({
        success: false,
        error: result.error,
        eventsFetched: result.events.length,
      }, { status: 502 });
    }

    // Get employee mapping
    const { data: empleados } = await supabase
      .from("checador_empleados")
      .select("id, hikvision_employee_id")
      .not("hikvision_employee_id", "is", null);

    const empMap = new Map<string, string>();
    if (empleados) {
      for (const e of empleados) {
        if (e.hikvision_employee_id) {
          empMap.set(e.hikvision_employee_id, e.id);
        }
      }
    }

    // Process events
    let nuevos = 0;
    let duplicados = 0;
    let sinMapear = 0;
    const registros: Array<{
      empleado_id: string;
      fecha: string;
      hora: string;
      tipo: string;
      origen: string;
      metodo: string;
      synced_from_device: boolean;
    }> = [];

    for (const evt of result.events) {
      const empNo = evt.employeeNoString || String(evt.employeeNo || "");
      const empId = empMap.get(empNo);

      if (!empId) {
        sinMapear++;
        continue;
      }

      if (!evt.time) continue;

      const dt = new Date(evt.time);
      if (isNaN(dt.getTime())) continue;

      const fecha = dt.toISOString().slice(0, 10);
      const hora = dt.toISOString();

      let metodo = "desconocido";
      const mode = evt.currentVerifyMode || "";
      if (mode.includes("face") || mode.includes("Face")) metodo = "facial";
      else if (mode.includes("finger") || mode.includes("Finger")) metodo = "huella";
      else if (mode.includes("card") || mode.includes("Card")) metodo = "tarjeta";

      registros.push({
        empleado_id: empId,
        fecha,
        hora,
        tipo: "entrada",
        origen: "hikvision_direct",
        metodo,
        synced_from_device: true,
      });
    }

    // Insert in batches of 500
    const batchSize = 500;
    for (let i = 0; i < registros.length; i += batchSize) {
      const batch = registros.slice(i, i + batchSize);
      const { error: insertError, count } = await supabase
        .from("checador_registros")
        .upsert(batch, {
          onConflict: "empleado_id,fecha,hora",
          ignoreDuplicates: true,
          count: "exact",
        });

      if (insertError) {
        console.error("Insert batch error:", insertError);
      } else {
        nuevos += count || 0;
      }
    }

    duplicados = registros.length - nuevos;

    await supabase.from("checador_sync_log").insert({
      tipo: "hikvision_direct",
      registros_nuevos: nuevos,
      registros_duplicados: duplicados,
      errores: sinMapear,
      detalles: {
        startDate,
        endDate,
        totalEvents: result.totalMatches,
        eventsFetched: result.events.length,
        mapped: registros.length,
        unmapped: sinMapear,
      },
    });

    return NextResponse.json({
      success: true,
      totalEvents: result.totalMatches,
      eventsFetched: result.events.length,
      registrosNuevos: nuevos,
      registrosDuplicados: duplicados,
      sinMapear,
    });
  } catch (err: unknown) {
    console.error("Hikvision sync error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error interno" },
      { status: 500 }
    );
  }
}

/** GET: Test connection to Hikvision */
export async function GET() {
  try {
    const result = await testHikvisionConnection();
    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, message: err instanceof Error ? err.message : "Error" },
      { status: 500 }
    );
  }
}
