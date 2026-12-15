"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  Download,
  FileSpreadsheet,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Clock,
  ArrowDownUp,
  Filter,
  User,
  Calendar,
  Plus,
  X,
  Save,
} from "lucide-react";

interface Empleado {
  id: string;
  full_name: string;
  numero_empleado: string | null;
  checador_departamentos: { nombre: string } | null;
}

interface Registro {
  id: string;
  fecha: string;
  hora: string;
  tipo: string;
  metodo: string;
  dispositivo: string | null;
  es_manual: boolean;
  notas: string | null;
  checador_empleados: {
    full_name: string;
    numero_empleado: string | null;
    checador_departamentos: { nombre: string } | null;
  } | null;
}

export default function ChecadorRegistros() {
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const pageSize = 50;

  // Filters
  const hoy = new Date().toISOString().split("T")[0];
  const hace7 = new Date(Date.now() - 7 * 86400000).toISOString().split("T")[0];
  const [desde, setDesde] = useState(hace7);
  const [hasta, setHasta] = useState(hoy);
  const [empleadoId, setEmpleadoId] = useState("");
  const [searchName, setSearchName] = useState("");

  // Modal registro manual
  const [showModal, setShowModal] = useState(false);
  const [manualForm, setManualForm] = useState({
    empleado_id: "",
    fecha: hoy,
    hora: "",
    tipo: "entrada",
    metodo: "manual",
    notas: "",
  });
  const [saving, setSaving] = useState(false);

  const fetchEmpleados = useCallback(async () => {
    const r = await fetch("/api/checador/empleados?status=activo");
    if (r.ok) {
      const d = await r.json();
      setEmpleados(Array.isArray(d) ? d : d.data || []);
    }
  }, []);

  const fetchRegistros = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (desde) params.set("desde", desde);
    if (hasta) params.set("hasta", hasta);
    if (empleadoId) params.set("empleado", empleadoId);
    params.set("page", String(page));

    const r = await fetch("/api/checador/registros?" + params.toString());
    if (r.ok) {
      const d = await r.json();
      setRegistros(d.data || []);
      setCount(d.count || 0);
    }
    setLoading(false);
  }, [desde, hasta, empleadoId, page]);

  useEffect(() => { fetchEmpleados(); }, [fetchEmpleados]);
  useEffect(() => { fetchRegistros(); }, [fetchRegistros]);

  const handleSync = async () => {
    setSyncing(true);
    // Trigger a re-fetch from Supabase (the bridge pushes data there)
    await fetchRegistros();
    setSyncing(false);
  };

  const handleExport = (formato: string) => {
    const params = new URLSearchParams();
    if (desde) params.set("desde", desde);
    if (hasta) params.set("hasta", hasta);
    if (empleadoId) params.set("empleado", empleadoId);
    params.set("formato", formato);
    window.open("/api/checador/registros/export?" + params.toString(), "_blank");
  };

  const handleManualSave = async () => {
    if (!manualForm.empleado_id || !manualForm.fecha || !manualForm.hora) return;
    setSaving(true);
    const r = await fetch("/api/checador/registros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(manualForm),
    });
    if (r.ok) {
      setShowModal(false);
      setManualForm({ empleado_id: "", fecha: hoy, hora: "", tipo: "entrada", metodo: "manual", notas: "" });
      fetchRegistros();
    }
    setSaving(false);
  };

  const totalPages = Math.ceil(count / pageSize);

  // Filter empleados by search
  const filteredEmpleados = searchName
    ? empleados.filter((e) => e.full_name.toLowerCase().includes(searchName.toLowerCase()))
    : empleados;

  const formatFecha = (f: string) => {
    const d = new Date(f + "T12:00:00");
    return d.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Registros de Asistencia</h1>
          <p className="text-sm text-slate-500">{count} registros encontrados</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
          >
            <RefreshCw size={16} className={syncing ? "animate-spin" : ""} />
            Sincronizar
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
          >
            <Plus size={16} />
            Registro Manual
          </button>
          <button
            onClick={() => handleExport("xlsx")}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
          >
            <FileSpreadsheet size={16} />
            Excel
          </button>
          <button
            onClick={() => handleExport("csv")}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
          >
            <Download size={16} />
            CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <div className="flex items-center gap-2 mb-3 text-sm font-medium text-slate-600">
          <Filter size={14} />
          Filtros
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Desde</label>
            <div className="relative">
              <Calendar size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                value={desde}
                onChange={(e) => { setDesde(e.target.value); setPage(0); }}
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Hasta</label>
            <div className="relative">
              <Calendar size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                value={hasta}
                onChange={(e) => { setHasta(e.target.value); setPage(0); }}
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Empleado</label>
            <div className="relative">
              <User size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                value={empleadoId}
                onChange={(e) => { setEmpleadoId(e.target.value); setPage(0); }}
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 appearance-none"
              >
                <option value="">Todos</option>
                {empleados.map((e) => (
                  <option key={e.id} value={e.id}>{e.full_name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex items-end">
            <button
              onClick={() => { setDesde(hace7); setHasta(hoy); setEmpleadoId(""); setPage(0); }}
              className="w-full rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Limpiar filtros
            </button>
          </div>
        </div>
        {/* Quick date filters */}
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            { label: "Hoy", fn: () => { setDesde(hoy); setHasta(hoy); } },
            { label: "Ayer", fn: () => { const a = new Date(Date.now() - 86400000).toISOString().split("T")[0]; setDesde(a); setHasta(a); } },
            { label: "Esta semana", fn: () => { setDesde(hace7); setHasta(hoy); } },
            { label: "Este mes", fn: () => { const m = new Date(); m.setDate(1); setDesde(m.toISOString().split("T")[0]); setHasta(hoy); } },
          ].map((f) => (
            <button
              key={f.label}
              onClick={() => { f.fn(); setPage(0); }}
              className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-400">
            <RefreshCw size={20} className="animate-spin mr-2" /> Cargando registros...
          </div>
        ) : registros.length === 0 ? (
          <div className="py-20 text-center text-slate-400">
            <Clock size={40} className="mx-auto mb-3 text-slate-300" />
            <p className="font-medium">No hay registros en este rango</p>
            <p className="text-sm mt-1">Ajusta los filtros o sincroniza el dispositivo</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Hora</th>
                  <th className="px-4 py-3">Empleado</th>
                  <th className="px-4 py-3 hidden sm:table-cell">Departamento</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3 hidden md:table-cell">Método</th>
                  <th className="px-4 py-3 hidden lg:table-cell">Origen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {registros.map((r) => (
                  <tr key={r.id} className="transition hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium text-slate-700">{formatFecha(r.fecha)}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{r.hora}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{r.checador_empleados?.full_name || "—"}</div>
                      <div className="text-xs text-slate-400">{r.checador_empleados?.numero_empleado || ""}</div>
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell text-slate-500">
                      {r.checador_empleados?.checador_departamentos?.nombre || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        r.tipo === "entrada"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-orange-50 text-orange-700"
                      }`}>
                        {r.tipo === "entrada" ? "↓ Entrada" : "↑ Salida"}
                      </span>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span className="text-slate-500 capitalize">{r.metodo || "—"}</span>
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${
                        r.es_manual
                          ? "bg-amber-50 text-amber-700"
                          : "bg-blue-50 text-blue-700"
                      }`}>
                        {r.es_manual ? "Manual" : "Dispositivo"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
            <p className="text-sm text-slate-500">
              Página {page + 1} de {totalPages}
            </p>
            <div className="flex gap-1">
              <button
                onClick={() => setPage(Math.max(0, page - 1))}
                disabled={page === 0}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => setPage(Math.min(totalPages - 1, page + 1))}
                disabled={page >= totalPages - 1}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Registro Manual */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowModal(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-800">Registro Manual</h3>
              <button onClick={() => setShowModal(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-600">Empleado *</label>
                <select
                  value={manualForm.empleado_id}
                  onChange={(e) => setManualForm({ ...manualForm, empleado_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                >
                  <option value="">Seleccionar empleado...</option>
                  {empleados.map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-600">Fecha *</label>
                  <input
                    type="date"
                    value={manualForm.fecha}
                    onChange={(e) => setManualForm({ ...manualForm, fecha: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-600">Hora *</label>
                  <input
                    type="time"
                    step="1"
                    value={manualForm.hora}
                    onChange={(e) => setManualForm({ ...manualForm, hora: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-600">Tipo</label>
                <select
                  value={manualForm.tipo}
                  onChange={(e) => setManualForm({ ...manualForm, tipo: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                >
                  <option value="entrada">Entrada</option>
                  <option value="salida">Salida</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-600">Notas</label>
                <input
                  type="text"
                  value={manualForm.notas}
                  onChange={(e) => setManualForm({ ...manualForm, notas: e.target.value })}
                  placeholder="Motivo del registro manual..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                onClick={handleManualSave}
                disabled={saving || !manualForm.empleado_id || !manualForm.hora}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Save size={16} />
                {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
