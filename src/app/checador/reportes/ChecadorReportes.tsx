"use client";

import { useEffect, useState, useCallback } from "react";
import { FileBarChart, Download, Calendar, Users, Clock, AlertTriangle, CheckCircle } from "lucide-react";

interface Empleado { id: string; full_name: string; numero_empleado: string | null }
interface ResumenEmpleado {
  empleado: Empleado;
  dias_trabajados: number;
  retardos: number;
  faltas: number;
  justificadas: number;
  horas_extra: number;
  asistencia_pct: number;
}

export default function ChecadorReportes() {
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [resumen, setResumen] = useState<ResumenEmpleado[]>([]);
  const [loading, setLoading] = useState(false);
  const [tipoReporte, setTipoReporte] = useState("mensual");
  const [mes, setMes] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [desde, setDesde] = useState(() => {
    const d = new Date(); d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [hasta, setHasta] = useState(() => new Date().toISOString().slice(0, 10));
  const [filtroEmpleado, setFiltroEmpleado] = useState("");

  useEffect(() => {
    fetch("/api/checador/empleados?status=activo").then((r) => r.json()).then(setEmpleados);
  }, []);

  const generarReporte = useCallback(async () => {
    setLoading(true);
    let fechaDesde = desde;
    let fechaHasta = hasta;
    if (tipoReporte === "mensual") {
      fechaDesde = `${mes}-01`;
      const [y, m] = mes.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      fechaHasta = `${mes}-${String(lastDay).padStart(2, "0")}`;
    }

    // Fetch registros for date range
    const params = new URLSearchParams({ desde: fechaDesde, hasta: fechaHasta });
    if (filtroEmpleado) params.set("empleado", filtroEmpleado);
    const regRes = await fetch(`/api/checador/registros?${params}`);
    const regJson = regRes.ok ? await regRes.json() : { data: [] };

    // Fetch incidencias
    const incParams = new URLSearchParams({ desde: fechaDesde, hasta: fechaHasta });
    if (filtroEmpleado) incParams.set("empleado", filtroEmpleado);
    const incRes = await fetch(`/api/checador/incidencias?${incParams}`);
    const incidencias = incRes.ok ? await incRes.json() : [];

    // Calculate days in range
    const d1 = new Date(fechaDesde);
    const d2 = new Date(fechaHasta);
    let diasLaborales = 0;
    for (let d = new Date(d1); d <= d2; d.setDate(d.getDate() + 1)) {
      const dow = d.getDay();
      if (dow !== 0 && dow !== 6) diasLaborales++;
    }

    // Build summary per employee
    const empMap = new Map<string, ResumenEmpleado>();
    const registros = regJson.data || [];

    // Count unique days per employee
    for (const r of registros) {
      const empId = r.empleado_id;
      if (!empMap.has(empId)) {
        empMap.set(empId, {
          empleado: { id: empId, full_name: r.checador_empleados?.full_name || "?", numero_empleado: r.checador_empleados?.numero_empleado },
          dias_trabajados: 0,
          retardos: 0,
          faltas: 0,
          justificadas: 0,
          horas_extra: 0,
          asistencia_pct: 0,
        });
      }
    }

    // Count unique dates per employee (simple count)
    const diasPorEmp = new Map<string, Set<string>>();
    for (const r of registros) {
      if (!diasPorEmp.has(r.empleado_id)) diasPorEmp.set(r.empleado_id, new Set());
      diasPorEmp.get(r.empleado_id)!.add(r.fecha);
    }
    for (const [empId, dias] of Array.from(diasPorEmp)) {
      const entry = empMap.get(empId);
      if (entry) {
        entry.dias_trabajados = dias.size;
        entry.asistencia_pct = diasLaborales > 0 ? Math.round((dias.size / diasLaborales) * 100) : 0;
        entry.faltas = Math.max(0, diasLaborales - dias.size);
      }
    }

    // Count incidencias
    for (const inc of incidencias) {
      const entry = empMap.get(inc.empleado_id);
      if (entry) {
        if (inc.tipo === "retardo") entry.retardos++;
        if (inc.tipo === "justificada" || inc.tipo === "permiso") entry.justificadas++;
      }
    }

    // If filtering and employee has no records, still show them
    if (filtroEmpleado && !empMap.has(filtroEmpleado)) {
      const emp = empleados.find((e) => e.id === filtroEmpleado);
      if (emp) {
        empMap.set(filtroEmpleado, {
          empleado: emp,
          dias_trabajados: 0, retardos: 0, faltas: diasLaborales, justificadas: 0, horas_extra: 0, asistencia_pct: 0,
        });
      }
    }

    setResumen(Array.from(empMap.values()).sort((a, b) => a.empleado.full_name.localeCompare(b.empleado.full_name)));
    setLoading(false);
  }, [tipoReporte, mes, desde, hasta, filtroEmpleado, empleados]);

  const exportarExcel = async () => {
    if (resumen.length === 0) return;
    // Create CSV
    const header = "No. Empleado,Nombre,Días Trabajados,Retardos,Faltas,Justificadas,% Asistencia";
    const rows = resumen.map((r) =>
      `${r.empleado.numero_empleado || ""},${r.empleado.full_name},${r.dias_trabajados},${r.retardos},${r.faltas},${r.justificadas},${r.asistencia_pct}%`
    );
    const csv = "﻿" + [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte_asistencia_${tipoReporte === "mensual" ? mes : `${desde}_${hasta}`}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Stats
  const totalEmpleados = resumen.length;
  const promedioAsistencia = totalEmpleados > 0 ? Math.round(resumen.reduce((s, r) => s + r.asistencia_pct, 0) / totalEmpleados) : 0;
  const totalRetardos = resumen.reduce((s, r) => s + r.retardos, 0);
  const totalFaltas = resumen.reduce((s, r) => s + r.faltas, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <FileBarChart className="text-indigo-500" size={28} /> Reportes de Asistencia
        </h1>
      </div>

      {/* Controls */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
        <div className="flex flex-col sm:flex-row gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Tipo</label>
            <select value={tipoReporte} onChange={(e) => setTipoReporte(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
              <option value="mensual">Mensual</option>
              <option value="personalizado">Personalizado</option>
            </select>
          </div>
          {tipoReporte === "mensual" ? (
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Mes</label>
              <input type="month" value={mes} onChange={(e) => setMes(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Desde</label>
                <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Hasta</label>
                <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
              </div>
            </>
          )}
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-500 mb-1">Empleado</label>
            <select value={filtroEmpleado} onChange={(e) => setFiltroEmpleado(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
              <option value="">Todos</option>
              {empleados.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
            </select>
          </div>
          <button onClick={generarReporte}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-medium transition whitespace-nowrap">
            <Calendar size={16} /> Generar
          </button>
          {resumen.length > 0 && (
            <button onClick={exportarExcel}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition whitespace-nowrap">
              <Download size={16} /> Exportar
            </button>
          )}
        </div>
      </div>

      {/* Stats cards */}
      {resumen.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 text-center">
            <Users size={20} className="mx-auto text-indigo-500 mb-1" />
            <p className="text-2xl font-bold text-slate-800 dark:text-white">{totalEmpleados}</p>
            <p className="text-xs text-slate-500">Empleados</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 text-center">
            <CheckCircle size={20} className="mx-auto text-emerald-500 mb-1" />
            <p className="text-2xl font-bold text-slate-800 dark:text-white">{promedioAsistencia}%</p>
            <p className="text-xs text-slate-500">Asistencia Promedio</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 text-center">
            <Clock size={20} className="mx-auto text-amber-500 mb-1" />
            <p className="text-2xl font-bold text-slate-800 dark:text-white">{totalRetardos}</p>
            <p className="text-xs text-slate-500">Retardos</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 text-center">
            <AlertTriangle size={20} className="mx-auto text-red-500 mb-1" />
            <p className="text-2xl font-bold text-slate-800 dark:text-white">{totalFaltas}</p>
            <p className="text-xs text-slate-500">Faltas</p>
          </div>
        </div>
      )}

      {/* Results table */}
      {loading ? (
        <div className="text-center py-12 text-slate-400">Generando reporte...</div>
      ) : resumen.length > 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-700/50 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-4 py-3">No.</th>
                  <th className="px-4 py-3">Empleado</th>
                  <th className="px-4 py-3 text-center">Días Trabajados</th>
                  <th className="px-4 py-3 text-center">Retardos</th>
                  <th className="px-4 py-3 text-center">Faltas</th>
                  <th className="px-4 py-3 text-center">Justificadas</th>
                  <th className="px-4 py-3 text-center">% Asistencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {resumen.map((r) => (
                  <tr key={r.empleado.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{r.empleado.numero_empleado || "—"}</td>
                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-white">{r.empleado.full_name}</td>
                    <td className="px-4 py-3 text-center">{r.dias_trabajados}</td>
                    <td className="px-4 py-3 text-center">
                      {r.retardos > 0 ? <span className="text-amber-600 font-medium">{r.retardos}</span> : "0"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {r.faltas > 0 ? <span className="text-red-600 font-medium">{r.faltas}</span> : "0"}
                    </td>
                    <td className="px-4 py-3 text-center">{r.justificadas}</td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-16 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div className={`h-full rounded-full ${r.asistencia_pct >= 90 ? "bg-emerald-500" : r.asistencia_pct >= 70 ? "bg-amber-500" : "bg-red-500"}`}
                            style={{ width: `${r.asistencia_pct}%` }} />
                        </div>
                        <span className="text-xs font-medium">{r.asistencia_pct}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="text-center py-12 text-slate-400">Selecciona un periodo y presiona &quot;Generar&quot; para ver el reporte</div>
      )}
    </div>
  );
}
