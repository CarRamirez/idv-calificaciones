import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getEffectiveProfile } from "@/lib/impersonation";
import ExcelJS from "exceljs";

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
  const desde = searchParams.get("desde");
  const hasta = searchParams.get("hasta");
  const empleado_id = searchParams.get("empleado");
  const formato = searchParams.get("formato") || "xlsx";

  // Fetch ALL records (no pagination) for export
  let query = supabase
    .from("checador_registros")
    .select("*, checador_empleados(full_name, numero_empleado, checador_departamentos(nombre))")
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });

  if (desde) query = query.gte("fecha", desde);
  if (hasta) query = query.lte("fecha", hasta);
  if (empleado_id) query = query.eq("empleado_id", empleado_id);

  // Paginate to avoid 1000-row limit
  const allData: any[] = [];
  let page = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await query.range(page * pageSize, (page + 1) * pageSize - 1);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data || data.length === 0) break;
    allData.push(...data);
    if (data.length < pageSize) break;
    page++;
  }

  if (formato === "xlsx") {
    return generateExcel(allData, desde, hasta);
  } else {
    // CSV fallback
    return generateCSV(allData);
  }
}

async function generateExcel(records: any[], desde: string | null, hasta: string | null) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Mnemósine - Instituto Don Vasco";
  const ws = wb.addWorksheet("Registros de Asistencia");

  // Title
  ws.mergeCells("A1:G1");
  const titleCell = ws.getCell("A1");
  titleCell.value = "Registros de Asistencia — Instituto Don Vasco";
  titleCell.font = { bold: true, size: 14 };
  titleCell.alignment = { horizontal: "center" };

  // Date range
  ws.mergeCells("A2:G2");
  const rangeCell = ws.getCell("A2");
  const rangeText = desde && hasta ? `Del ${desde} al ${hasta}` : desde ? `Desde ${desde}` : hasta ? `Hasta ${hasta}` : "Todos los registros";
  rangeCell.value = rangeText;
  rangeCell.font = { size: 11, italic: true };
  rangeCell.alignment = { horizontal: "center" };

  // Empty row
  ws.addRow([]);

  // Headers
  const headers = ["Fecha", "Hora", "Empleado", "No. Empleado", "Departamento", "Tipo", "Método"];
  const headerRow = ws.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4338CA" } };
    cell.alignment = { horizontal: "center" };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF000000" } },
    };
  });

  // Data rows
  for (const r of records) {
    const emp = r.checador_empleados || {};
    const depto = emp.checador_departamentos?.nombre || "—";
    ws.addRow([
      r.fecha,
      r.hora,
      emp.full_name || "—",
      emp.numero_empleado || "—",
      depto,
      r.tipo === "entrada" ? "Entrada" : "Salida",
      r.metodo || "—",
    ]);
  }

  // Column widths
  ws.getColumn(1).width = 14;
  ws.getColumn(2).width = 10;
  ws.getColumn(3).width = 35;
  ws.getColumn(4).width = 14;
  ws.getColumn(5).width = 20;
  ws.getColumn(6).width = 10;
  ws.getColumn(7).width = 12;

  // Footer
  const footerRow = ws.addRow([]);
  const totalRow = ws.addRow([`Total: ${records.length} registros`, "", "", "", "", "", `Generado: ${new Date().toLocaleString("es-MX")}`]);
  totalRow.getCell(1).font = { bold: true, size: 10 };
  totalRow.getCell(7).font = { italic: true, size: 9 };

  const buffer = await wb.xlsx.writeBuffer();
  return new NextResponse(buffer as any, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="asistencia_${desde || "todos"}_${hasta || "todos"}.xlsx"`,
    },
  });
}

function generateCSV(records: any[]) {
  const lines = ["Fecha,Hora,Empleado,No. Empleado,Departamento,Tipo,Método"];
  for (const r of records) {
    const emp = r.checador_empleados || {};
    const depto = emp.checador_departamentos?.nombre || "";
    lines.push([
      r.fecha,
      r.hora,
      `"${(emp.full_name || "").replace(/"/g, '""')}"`,
      emp.numero_empleado || "",
      `"${depto.replace(/"/g, '""')}"`,
      r.tipo,
      r.metodo || "",
    ].join(","));
  }
  const csv = lines.join("\n");
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="asistencia.csv"`,
    },
  });
}
