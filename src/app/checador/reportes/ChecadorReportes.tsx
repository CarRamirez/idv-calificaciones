"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { FileBarChart, Download, Calendar, Users, Clock, AlertTriangle, CheckCircle, TrendingUp, BarChart3 } from "lucide-react";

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

/* ── School evaluation periods with calendar date ranges (ciclo 2026-2027) ── */
const PERIODOS_ESCOLARES = [
  { number: 1, label: "Septiembre",  desde: "2026-09-01", hasta: "2026-09-30" },
  { number: 2, label: "Octubre",     desde: "2026-10-01", hasta: "2026-10-31" },
  { number: 3, label: "Nov - Dic",   desde: "2026-11-01", hasta: "2026-12-20" },
  { number: 4, label: "Ene - Feb",   desde: "2027-01-07", hasta: "2027-02-28" },
  { number: 5, label: "Marzo",       desde: "2027-03-01", hasta: "2027-03-31" },
  { number: 6, label: "Abril",       desde: "2027-04-01", hasta: "2027-04-30" },
  { number: 7, label: "Mayo",        desde: "2027-05-01", hasta: "2027-05-31" },
  { number: 8, label: "Julio Final", desde: "2027-06-01", hasta: "2027-07-15" },
];

const TRIMESTRES = [
  { number: 1, label: "1er Trimestre", periodos: [1, 2] },
  { number: 2, label: "2º Trimestre",  periodos: [3, 4] },
  { number: 3, label: "3er Trimestre",  periodos: [5, 6, 7, 8] },
];

function countWorkdays(from: string, to: string): number {
  const d1 = new Date(from + "T00:00:00");
  const d2 = new Date(to + "T00:00:00");
  let count = 0;
  for (let d = new Date(d1); d <= d2; d.setDate(d.getDate() + 1)) {
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

export default function ChecadorReportes() {
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [resumen, setResumen] = useState<ResumenEmpleado[]>([]);
  const [loading, setLoading] = useState(false);
  const [tipoReporte, setTipoReporte] = useState("periodo");
  const [periodoSeleccionado, setPeriodoSeleccionado] = useState<number | null>(null); // null = all/accumulated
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

  // Comparative data for all periods
  const [comparativa, setComparativa] = useState<{ periodo: number; label: string; promedioAsistencia: number; totalRetardos: number; totalFaltas: number; empleados: number }[]>([]);
  const [showComparativa, setShowComparativa] = useState(false);

  useEffect(() => {
    fetch("/api/checador/empleados?status=activo").then((r) => r.json()).then(setEmpleados);
  }, []);

  // Determine which periods have already started (today or past)
  const periodosDisponibles = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return PERIODOS_ESCOLARES.filter((p) => p.desde <= today);
  }, []);

  // Set initial period to current one
  useEffect(() => {
    if (tipoReporte === "periodo" && periodoSeleccionado === null && periodosDisponibles.length > 0) {
      const today = new Date().toISOString().slice(0, 10);
      const current = periodosDisponibles.find((p) => p.desde <= today && p.hasta >= today);
      setPeriodoSeleccionado(current ? current.number : periodosDisponibles[periodosDisponibles.length - 1].number);
    }
  }, [tipoReporte, periodosDisponibles]);

  const buildResumen = useCallback(async (fechaDesde: string, fechaHasta: string, empFilter: string) => {
    const params = new URLSearchParams({ desde: fechaDesde, hasta: fechaHasta });
    if (empFilter) params.set("empleado", empFilter);
    const regRes = await fetch(`/api/checador/registros?${params}`);
    const regJson = regRes.ok ? await regRes.json() : { data: [] };

    const incParams = new URLSearchParams({ desde: fechaDesde, hasta: fechaHasta });
    if (empFilter) incParams.set("empleado", empFilter);
    const incRes = await fetch(`/api/checador/incidencias?${incParams}`);
    const incidencias = incRes.ok ? await incRes.json() : [];

    const diasLaborales = countWorkdays(fechaDesde, fechaHasta);
    const registros = regJson.data || [];

    const empMap = new Map<string, ResumenEmpleado>();
    for (const r of registros) {
      const empId = r.empleado_id;
      if (!empMap.has(empId)) {
        empMap.set(empId, {
          empleado: { id: empId, full_name: r.checador_empleados?.full_name || "?", numero_empleado: r.checador_empleados?.numero_empleado },
          dias_trabajados: 0, retardos: 0, faltas: 0, justificadas: 0, horas_extra: 0, asistencia_pct: 0,
        });
      }
    }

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

    for (const inc of incidencias) {
      const entry = empMap.get(inc.empleado_id);
      if (entry) {
        if (inc.tipo === "retardo") entry.retardos++;
        if (inc.tipo === "justificada" || inc.tipo === "permiso") entry.justificadas++;
      }
    }

    if (empFilter && !empMap.has(empFilter)) {
      const emp = empleados.find((e) => e.id === empFilter);
      if (emp) {
        empMap.set(empFilter, {
          empleado: emp,
          dias_trabajados: 0, retardos: 0, faltas: diasLaborales, justificadas: 0, horas_extra: 0, asistencia_pct: 0,
        });
      }
    }

    return Array.from(empMap.values()).sort((a, b) => a.empleado.full_name.localeCompare(b.empleado.full_name));
  }, [empleados]);

  const generarReporte = useCallback(async () => {
    setLoading(true);
    setShowComparativa(false);

    if (tipoReporte === "periodo") {
      if (periodoSeleccionado === null || periodoSeleccionado === 0) {
        // Accumulated: show summary across all available periods
        const compData: typeof comparativa = [];

        for (const p of periodosDisponibles) {
          const today = new Date().toISOString().slice(0, 10);
          const hastaEfectivo = p.hasta > today ? today : p.hasta;
          const res = await buildResumen(p.desde, hastaEfectivo, filtroEmpleado);
          const totalEmp = res.length;
          const promAsist = totalEmp > 0 ? Math.round(res.reduce((s, r) => s + r.asistencia_pct, 0) / totalEmp) : 0;
          compData.push({
            periodo: p.number,
            label: p.label,
            promedioAsistencia: promAsist,
            totalRetardos: res.reduce((s, r) => s + r.retardos, 0),
            totalFaltas: res.reduce((s, r) => s + r.faltas, 0),
            empleados: totalEmp,
          });
        }

        // Build accumulated resumen
        const allDesde = periodosDisponibles[0]?.desde || "2026-09-01";
        const today = new Date().toISOString().slice(0, 10);
        const lastAvailable = periodosDisponibles[periodosDisponibles.length - 1];
        const allHasta = lastAvailable && lastAvailable.hasta < today ? lastAvailable.hasta : today;
        const acumuladoTotal = await buildResumen(allDesde, allHasta, filtroEmpleado);

        setComparativa(compData);
        setShowComparativa(true);
        setResumen(acumuladoTotal);
      } else if (periodoSeleccionado < 0) {
        // Trimester: combine the periods of that trimester
        const tri = TRIMESTRES.find((t) => t.number === -periodoSeleccionado);
        if (tri) {
          const triPeriodos = PERIODOS_ESCOLARES.filter((p) =>
            tri.periodos.includes(p.number) && periodosDisponibles.some((x) => x.number === p.number)
          );
          if (triPeriodos.length > 0) {
            const triDesde = triPeriodos[0].desde;
            const today = new Date().toISOString().slice(0, 10);
            const lastP = triPeriodos[triPeriodos.length - 1];
            const triHasta = lastP.hasta > today ? today : lastP.hasta;
            const res = await buildResumen(triDesde, triHasta, filtroEmpleado);

            // Also build comparative for the sub-periods
            const compData: typeof comparativa = [];
            for (const p of triPeriodos) {
              const hastaEfectivo = p.hasta > today ? today : p.hasta;
              const subRes = await buildResumen(p.desde, hastaEfectivo, filtroEmpleado);
              const totalEmp = subRes.length;
              const promAsist = totalEmp > 0 ? Math.round(subRes.reduce((s, r) => s + r.asistencia_pct, 0) / totalEmp) : 0;
              compData.push({
                periodo: p.number,
                label: p.label,
                promedioAsistencia: promAsist,
                totalRetardos: subRes.reduce((s, r) => s + r.retardos, 0),
                totalFaltas: subRes.reduce((s, r) => s + r.faltas, 0),
                empleados: totalEmp,
              });
            }

            setComparativa(compData);
            setShowComparativa(compData.length > 1);
            setResumen(res);
          }
        }
      } else {
        const p = PERIODOS_ESCOLARES.find((x) => x.number === periodoSeleccionado);
        if (p) {
          const today = new Date().toISOString().slice(0, 10);
          const hastaEfectivo = p.hasta > today ? today : p.hasta;
          const res = await buildResumen(p.desde, hastaEfectivo, filtroEmpleado);
          setResumen(res);
          setComparativa([]);
        }
      }
    } else if (tipoReporte === "mensual") {
      const fechaDesde = `${mes}-01`;
      const [y, m] = mes.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const fechaHasta = `${mes}-${String(lastDay).padStart(2, "0")}`;
      const res = await buildResumen(fechaDesde, fechaHasta, filtroEmpleado);
      setResumen(res);
      setComparativa([]);
    } else {
      const res = await buildResumen(desde, hasta, filtroEmpleado);
      setResumen(res);
      setComparativa([]);
    }

    setLoading(false);
  }, [tipoReporte, periodoSeleccionado, mes, desde, hasta, filtroEmpleado, periodosDisponibles, buildResumen]);

  const exportarCSV = async () => {
    if (resumen.length === 0) return;
    const header = "No. Empleado,Nombre,Días Trabajados,Retardos,Faltas,Justificadas,% Asistencia";
    const rows = resumen.map((r) =>
      `${r.empleado.numero_empleado || ""},${r.empleado.full_name},${r.dias_trabajados},${r.retardos},${r.faltas},${r.justificadas},${r.asistencia_pct}%`
    );
    const csv = "﻿" + [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    let filename = "reporte_asistencia";
    if (tipoReporte === "periodo" && periodoSeleccionado) {
      const p = PERIODOS_ESCOLARES.find((x) => x.number === periodoSeleccionado);
      filename += `_${p?.label.replace(/\s+/g, "_") || periodoSeleccionado}`;
    } else if (tipoReporte === "periodo") {
      filename += "_acumulado";
    } else if (tipoReporte === "mensual") {
      filename += `_${mes}`;
    } else {
      filename += `_${desde}_${hasta}`;
    }
    a.download = `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportarExcel = async () => {
    if (resumen.length === 0) return;
    let label = "Reporte";
    if (tipoReporte === "periodo" && periodoSeleccionado) {
      const p = PERIODOS_ESCOLARES.find((x) => x.number === periodoSeleccionado);
      label = p?.label || `Periodo ${periodoSeleccionado}`;
    } else if (tipoReporte === "periodo") {
      label = "Acumulado";
    } else if (tipoReporte === "mensual") {
      label = mes;
    } else {
      label = `${desde} a ${hasta}`;
    }

    const params = new URLSearchParams({ label });
    if (tipoReporte === "periodo" && periodoSeleccionado) {
      const p = PERIODOS_ESCOLARES.find((x) => x.number === periodoSeleccionado);
      if (p) {
        const today = new Date().toISOString().slice(0, 10);
        params.set("desde", p.desde);
        params.set("hasta", p.hasta > today ? today : p.hasta);
      }
    } else if (tipoReporte === "periodo") {
      const allDesde = periodosDisponibles[0]?.desde || "2026-09-01";
      const today = new Date().toISOString().slice(0, 10);
      const last = periodosDisponibles[periodosDisponibles.length - 1];
      params.set("desde", allDesde);
      params.set("hasta", last && last.hasta < today ? last.hasta : today);
    } else if (tipoReporte === "mensual") {
      const fechaDesde = `${mes}-01`;
      const [y, m] = mes.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      params.set("desde", fechaDesde);
      params.set("hasta", `${mes}-${String(lastDay).padStart(2, "0")}`);
    } else {
      params.set("desde", desde);
      params.set("hasta", hasta);
    }
    if (filtroEmpleado) params.set("empleado", filtroEmpleado);

    const res = await fetch(`/api/checador/registros/export?${params}`);
    if (!res.ok) { alert("Error al exportar"); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte_asistencia_${label.replace(/\s+/g, "_")}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Stats
  const totalEmpleados = resumen.length;
  const promedioAsistencia = totalEmpleados > 0 ? Math.round(resumen.reduce((s, r) => s + r.asistencia_pct, 0) / totalEmpleados) : 0;
  const totalRetardos = resumen.reduce((s, r) => s + r.retardos, 0);
  const totalFaltas = resumen.reduce((s, r) => s + r.faltas, 0);

  // Current period label
  const periodoLabel = useMemo(() => {
    if (tipoReporte !== "periodo") return "";
    if (periodoSeleccionado === null || periodoSeleccionado === 0) return "Acumulado";
    return PERIODOS_ESCOLARES.find((p) => p.number === periodoSeleccionado)?.label || "";
  }, [tipoReporte, periodoSeleccionado]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <FileBarChart className="text-indigo-500" size={28} /> Reportes de Asistencia
        </h1>
        <p className="text-sm text-slate-500 mt-1">Consulta por periodo escolar, mes o rango personalizado</p>
      </div>

      {/* Controls */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
        {/* Report type selector */}
        <div className="flex gap-2 flex-wrap">
          {[
            { value: "periodo", label: "Por periodo escolar", icon: <BarChart3 size={14} /> },
            { value: "mensual", label: "Mensual", icon: <Calendar size={14} /> },
            { value: "personalizado", label: "Personalizado", icon: <Calendar size={14} /> },
          ].map((t) => (
            <button key={t.value} onClick={() => { setTipoReporte(t.value); setResumen([]); setComparativa([]); setShowComparativa(false); }}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                tipoReporte === t.value
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600"
              }`}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* Period pills (only for "periodo" type) */}
        {tipoReporte === "periodo" && (
          <div className="overflow-x-auto">
            <div className="flex gap-1 min-w-max">
              <button onClick={() => setPeriodoSeleccionado(0)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  periodoSeleccionado === 0 ? "bg-slate-800 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700"
                }`}>
                Acumulado
              </button>
              <span className="w-px bg-slate-200 dark:bg-slate-600 mx-1" />
              {PERIODOS_ESCOLARES.map((p) => {
                const available = periodosDisponibles.some((x) => x.number === p.number);
                return (
                  <button key={p.number} onClick={() => available && setPeriodoSeleccionado(p.number)}
                    disabled={!available}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      periodoSeleccionado === p.number
                        ? "bg-indigo-600 text-white shadow-sm"
                        : available
                          ? "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                          : "text-slate-300 dark:text-slate-600 cursor-not-allowed"
                    }`}>
                    {p.label}
                  </button>
                );
              })}
              <span className="w-px bg-slate-200 dark:bg-slate-600 mx-1" />
              {TRIMESTRES.map((t) => {
                const available = t.periodos.some((pn) => periodosDisponibles.some((x) => x.number === pn));
                return (
                  <button key={`t${t.number}`} onClick={() => {
                    if (!available) return;
                    // For trimester, set periodoSeleccionado to negative number
                    setPeriodoSeleccionado(-t.number);
                  }}
                    disabled={!available}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      periodoSeleccionado === -t.number
                        ? "bg-violet-600 text-white shadow-sm"
                        : available
                          ? "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                          : "text-slate-300 dark:text-slate-600 cursor-not-allowed"
                    }`}>
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Monthly / Custom controls */}
        <div className="flex flex-col sm:flex-row gap-3 items-end">
          {tipoReporte === "mensual" && (
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Mes</label>
              <input type="month" value={mes} onChange={(e) => setMes(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
            </div>
          )}
          {tipoReporte === "personalizado" && (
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
            <>
              <button onClick={exportarCSV}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition whitespace-nowrap">
                <Download size={16} /> CSV
              </button>
              <button onClick={exportarExcel}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition whitespace-nowrap">
                <Download size={16} /> Excel
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Comparative summary across periods ── */}
      {showComparativa && comparativa.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-indigo-500 to-violet-500">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <TrendingUp size={16} /> Comparativa por periodo escolar
            </h3>
          </div>
          <div className="p-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-3 py-2">Periodo</th>
                    <th className="px-3 py-2 text-center">Empleados</th>
                    <th className="px-3 py-2 text-center">% Asistencia</th>
                    <th className="px-3 py-2 text-center">Retardos</th>
                    <th className="px-3 py-2 text-center">Faltas</th>
                    <th className="px-3 py-2">Tendencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {comparativa.map((c, i) => (
                    <tr key={c.periodo} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition">
                      <td className="px-3 py-2.5">
                        <span className="font-medium text-slate-800 dark:text-white">{c.label}</span>
                      </td>
                      <td className="px-3 py-2.5 text-center text-slate-600 dark:text-slate-300">{c.empleados}</td>
                      <td className="px-3 py-2.5 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-16 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div className={`h-full rounded-full ${c.promedioAsistencia >= 90 ? "bg-emerald-500" : c.promedioAsistencia >= 70 ? "bg-amber-500" : "bg-red-500"}`}
                              style={{ width: `${c.promedioAsistencia}%` }} />
                          </div>
                          <span className={`text-sm font-bold tabular-nums ${c.promedioAsistencia >= 90 ? "text-emerald-600" : c.promedioAsistencia >= 70 ? "text-amber-600" : "text-red-600"}`}>
                            {c.promedioAsistencia}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {c.totalRetardos > 0 ? <span className="text-amber-600 font-medium">{c.totalRetardos}</span> : <span className="text-slate-400">0</span>}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {c.totalFaltas > 0 ? <span className="text-red-600 font-medium">{c.totalFaltas}</span> : <span className="text-slate-400">0</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        {i > 0 && (
                          <span className={`text-xs font-medium ${
                            c.promedioAsistencia > comparativa[i - 1].promedioAsistencia ? "text-emerald-600" :
                            c.promedioAsistencia < comparativa[i - 1].promedioAsistencia ? "text-red-600" : "text-slate-400"
                          }`}>
                            {c.promedioAsistencia > comparativa[i - 1].promedioAsistencia ? "▲" :
                             c.promedioAsistencia < comparativa[i - 1].promedioAsistencia ? "▼" : "="}{" "}
                            {Math.abs(c.promedioAsistencia - comparativa[i - 1].promedioAsistencia)}%
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {comparativa.length > 1 && (
                  <tfoot>
                    <tr className="bg-slate-50 dark:bg-slate-700/50 font-semibold text-slate-800 dark:text-white">
                      <td className="px-3 py-2.5">Promedio acumulado</td>
                      <td className="px-3 py-2.5 text-center">{totalEmpleados}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`text-sm font-bold ${promedioAsistencia >= 90 ? "text-emerald-600" : promedioAsistencia >= 70 ? "text-amber-600" : "text-red-600"}`}>
                          {promedioAsistencia}%
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center text-amber-600">{totalRetardos}</td>
                      <td className="px-3 py-2.5 text-center text-red-600">{totalFaltas}</td>
                      <td className="px-3 py-2.5" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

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
            <p className={`text-2xl font-bold ${promedioAsistencia >= 90 ? "text-emerald-600" : promedioAsistencia >= 70 ? "text-amber-600" : "text-red-600"}`}>
              {promedioAsistencia}%
            </p>
            <p className="text-xs text-slate-500">Asistencia Promedio{tipoReporte === "periodo" && periodoLabel ? ` (${periodoLabel})` : ""}</p>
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
        <div className="text-center py-12">
          <div className="inline-flex items-center gap-3">
            <div className="animate-spin h-5 w-5 border-2 border-indigo-600 border-t-transparent rounded-full" />
            <span className="text-slate-400">Generando reporte{tipoReporte === "periodo" && (periodoSeleccionado === 0 || periodoSeleccionado === null) ? " comparativo…" : "…"}</span>
          </div>
        </div>
      ) : resumen.length > 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          {tipoReporte === "periodo" && periodoLabel && (
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-700/50 border-b border-slate-200 dark:border-slate-700">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {showComparativa ? "Detalle acumulado" : periodoLabel}
                {tipoReporte === "periodo" && periodoSeleccionado && periodoSeleccionado > 0 && (
                  <span className="normal-case font-normal text-slate-400 ml-2">
                    ({PERIODOS_ESCOLARES.find((p) => p.number === periodoSeleccionado)?.desde} a {PERIODOS_ESCOLARES.find((p) => p.number === periodoSeleccionado)?.hasta})
                  </span>
                )}
              </p>
            </div>
          )}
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
        <div className="text-center py-12 text-slate-400">
          {tipoReporte === "periodo"
            ? "Selecciona un periodo y presiona \"Generar\" para ver el reporte"
            : "Selecciona un rango y presiona \"Generar\" para ver el reporte"}
        </div>
      )}
    </div>
  );
}
