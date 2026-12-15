"use client";

import { useEffect, useState, useCallback } from "react";
import { ScanLine, Search, ChevronLeft, ChevronRight, Plus, Calendar, X, Save } from "lucide-react";

interface Registro {
  id: string;
  empleado_id: string;
  fecha: string;
  hora: string;
  tipo: string;
  metodo: string | null;
  es_manual: boolean;
  notas: string | null;
  checador_empleados: {
    full_name: string;
    numero_empleado: string | null;
    checador_departamentos: { nombre: string } | null;
  };
}

interface Empleado { id: string; full_name: string; numero_empleado: string | null }

export default function ChecadorRegistros() {
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [loading, setLoading] = useState(true);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [desde, setDesde] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [hasta, setHasta] = useState(() => new Date().toISOString().slice(0, 10));
  const [filtroEmpleado, setFiltroEmpleado] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({ empleado_id: "", fecha: new Date().toISOString().slice(0, 10), hora: "", tipo: "entrada", notas: "" });
  const [saving, setSaving] = useState(false);

  const fetchRegistros = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page) });
    if (desde) params.set("desde", desde);
    if (hasta) params.set("hasta", hasta);
    if (filtroEmpleado) params.set("empleado", filtroEmpleado);
    const res = await fetch(`/api/checador/registros?${params}`);
    if (res.ok) {
      const json = await res.json();
      setRegistros(json.data || []);
      setCount(json.count || 0);
    }
    setLoading(false);
  }, [page, desde, hasta, filtroEmpleado]);

  useEffect(() => {
    fetch("/api/checador/empleados?status=activo").then((r) => r.json()).then(setEmpleados);
  }, []);

  useEffect(() => { fetchRegistros(); }, [fetchRegistros]);

  const saveManual = async () => {
    if (!manualForm.empleado_id || !manualForm.hora) return;
    setSaving(true);
    const horaFull = `${manualForm.fecha}T${manualForm.hora}:00`;
    await fetch("/api/checador/registros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...manualForm, fecha: manualForm.fecha, hora: horaFull }),
    });
    setShowManual(false);
    fetchRegistros();
    setSaving(false);
  };

  const totalPages = Math.ceil(count / 100);

  const formatTime = (iso: string) => {
    try { return new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }); }
    catch { return iso; }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <ScanLine className="text-indigo-500" size={28} /> Registros de Asistencia
          </h1>
          <p className="text-sm text-slate-500 mt-1">{count} registro{count !== 1 ? "s" : ""} encontrado{count !== 1 ? "s" : ""}</p>
        </div>
        <button onClick={() => setShowManual(true)} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition">
          <Plus size={16} /> Registro Manual
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Desde</label>
          <input type="date" value={desde} onChange={(e) => { setDesde(e.target.value); setPage(0); }}
            className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Hasta</label>
          <input type="date" value={hasta} onChange={(e) => { setHasta(e.target.value); setPage(0); }}
            className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
        <div className="flex-1">
          <label className="block text-xs font-medium text-slate-500 mb-1">Empleado</label>
          <select value={filtroEmpleado} onChange={(e) => { setFiltroEmpleado(e.target.value); setPage(0); }}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
            <option value="">Todos</option>
            {empleados.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-700/50 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Hora</th>
                <th className="px-4 py-3">Empleado</th>
                <th className="px-4 py-3">Departamento</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Método</th>
                <th className="px-4 py-3">Origen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400">Cargando...</td></tr>
              ) : registros.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400">No hay registros en este rango</td></tr>
              ) : registros.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition">
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.fecha}</td>
                  <td className="px-4 py-3 font-mono text-slate-800 dark:text-white">{formatTime(r.hora)}</td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-white">{r.checador_empleados?.full_name}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.checador_empleados?.checador_departamentos?.nombre || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                      r.tipo === "entrada" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400" :
                      "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400"
                    }`}>{r.tipo}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-500 capitalize">{r.metodo || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs ${r.es_manual ? "text-amber-500" : "text-slate-400"}`}>
                      {r.es_manual ? "Manual" : "Dispositivo"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-700">
            <span className="text-xs text-slate-500">Página {page + 1} de {totalPages}</span>
            <div className="flex gap-1">
              <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30"><ChevronLeft size={16} /></button>
              <button onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30"><ChevronRight size={16} /></button>
            </div>
          </div>
        )}
      </div>

      {/* Modal registro manual */}
      {showManual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => setShowManual(false)}>
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700">
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">Registro Manual</h2>
              <button onClick={() => setShowManual(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"><X size={18} /></button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Empleado *</label>
                <select value={manualForm.empleado_id} onChange={(e) => setManualForm({ ...manualForm, empleado_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                  <option value="">Seleccionar...</option>
                  {empleados.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Fecha</label>
                  <input type="date" value={manualForm.fecha} onChange={(e) => setManualForm({ ...manualForm, fecha: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Hora *</label>
                  <input type="time" value={manualForm.hora} onChange={(e) => setManualForm({ ...manualForm, hora: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tipo</label>
                <select value={manualForm.tipo} onChange={(e) => setManualForm({ ...manualForm, tipo: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                  <option value="entrada">Entrada</option>
                  <option value="salida">Salida</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Notas</label>
                <input type="text" value={manualForm.notas} onChange={(e) => setManualForm({ ...manualForm, notas: e.target.value })}
                  placeholder="Motivo del registro manual"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-700">
              <button onClick={() => setShowManual(false)} className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">Cancelar</button>
              <button onClick={saveManual} disabled={saving || !manualForm.empleado_id || !manualForm.hora}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50">
                <Save size={15} /> {saving ? "Guardando..." : "Registrar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
