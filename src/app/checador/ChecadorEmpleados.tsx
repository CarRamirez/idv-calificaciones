"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  Plus,
  Pencil,
  UserX,
  Fingerprint,
  X,
  Save,
  Filter,
} from "lucide-react";

interface Departamento { id: string; nombre: string }
interface Horario { id: string; nombre: string; hora_entrada: string; hora_salida: string }
interface Empleado {
  id: string;
  numero_empleado: string | null;
  full_name: string;
  departamento_id: string | null;
  puesto: string | null;
  horario_id: string | null;
  hikvision_employee_id: string | null;
  metodo_verificacion: string;
  status: string;
  fecha_ingreso: string | null;
  notas: string | null;
  checador_departamentos: { nombre: string } | null;
  checador_horarios: { nombre: string; hora_entrada: string; hora_salida: string } | null;
}

const EMPTY_FORM = {
  full_name: "",
  numero_empleado: "",
  departamento_id: "",
  puesto: "",
  horario_id: "",
  hikvision_employee_id: "",
  metodo_verificacion: "huella",
  fecha_ingreso: "",
  notas: "",
};

export default function ChecadorEmpleados({ profile }: { profile: { role: string } }) {
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterDepto, setFilterDepto] = useState("");
  const [filterStatus, setFilterStatus] = useState("activo");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fetchEmpleados = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("status", filterStatus);
    if (filterDepto) params.set("departamento", filterDepto);
    if (search) params.set("q", search);
    const res = await fetch(`/api/checador/empleados?${params}`);
    if (res.ok) setEmpleados(await res.json());
    setLoading(false);
  }, [filterStatus, filterDepto, search]);

  useEffect(() => {
    Promise.all([
      fetch("/api/checador/departamentos").then((r) => r.json()),
      fetch("/api/checador/horarios").then((r) => r.json()),
    ]).then(([d, h]) => {
      setDepartamentos(d);
      setHorarios(h);
    });
  }, []);

  useEffect(() => { fetchEmpleados(); }, [fetchEmpleados]);

  const openNew = () => { setForm(EMPTY_FORM); setEditingId(null); setShowModal(true); };
  const openEdit = (e: Empleado) => {
    setForm({
      full_name: e.full_name,
      numero_empleado: e.numero_empleado || "",
      departamento_id: e.departamento_id || "",
      puesto: e.puesto || "",
      horario_id: e.horario_id || "",
      hikvision_employee_id: e.hikvision_employee_id || "",
      metodo_verificacion: e.metodo_verificacion || "huella",
      fecha_ingreso: e.fecha_ingreso || "",
      notas: e.notas || "",
    });
    setEditingId(e.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    setSaving(true);
    const method = editingId ? "PUT" : "POST";
    const body = editingId ? { ...form, id: editingId } : form;
    const res = await fetch("/api/checador/empleados", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) { setShowModal(false); fetchEmpleados(); }
    setSaving(false);
  };

  const toggleStatus = async (emp: Empleado) => {
    const newStatus = emp.status === "activo" ? "inactivo" : "activo";
    await fetch("/api/checador/empleados", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: emp.id, status: newStatus }),
    });
    fetchEmpleados();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Fingerprint className="text-indigo-500" size={28} /> Checador — Empleados
          </h1>
          <p className="text-sm text-slate-500 mt-1">{empleados.length} empleado{empleados.length !== 1 ? "s" : ""} registrado{empleados.length !== 1 ? "s" : ""}</p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition">
          <Plus size={16} /> Nuevo Empleado
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>
        <select value={filterDepto} onChange={(e) => setFilterDepto(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
          <option value="">Todos los departamentos</option>
          {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
          <option value="activo">Activos</option>
          <option value="inactivo">Inactivos</option>
          <option value="baja">Baja</option>
          <option value="todos">Todos</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-700/50 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <th className="px-4 py-3">No.</th>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Departamento</th>
                <th className="px-4 py-3">Puesto</th>
                <th className="px-4 py-3">Horario</th>
                <th className="px-4 py-3">Método</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400">Cargando...</td></tr>
              ) : empleados.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400">No se encontraron empleados</td></tr>
              ) : empleados.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{emp.numero_empleado || "—"}</td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-white">{emp.full_name}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{emp.checador_departamentos?.nombre || "—"}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{emp.puesto || "—"}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {emp.checador_horarios ? `${emp.checador_horarios.nombre} (${emp.checador_horarios.hora_entrada.slice(0,5)}–${emp.checador_horarios.hora_salida.slice(0,5)})` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 capitalize">
                      {emp.metodo_verificacion}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                      emp.status === "activo" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400" :
                      emp.status === "inactivo" ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400" :
                      "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-400"
                    }`}>
                      {emp.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => openEdit(emp)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-indigo-600 transition" title="Editar">
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => toggleStatus(emp)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-amber-600 transition"
                        title={emp.status === "activo" ? "Desactivar" : "Activar"}>
                        <UserX size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => setShowModal(false)}>
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700">
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">{editingId ? "Editar Empleado" : "Nuevo Empleado"}</h2>
              <button onClick={() => setShowModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"><X size={18} /></button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nombre completo *</label>
                <input type="text" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">No. Empleado</label>
                  <input type="text" value={form.numero_empleado} onChange={(e) => setForm({ ...form, numero_empleado: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">ID Hikvision</label>
                  <input type="text" value={form.hikvision_employee_id} onChange={(e) => setForm({ ...form, hikvision_employee_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Departamento</label>
                  <select value={form.departamento_id} onChange={(e) => setForm({ ...form, departamento_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none">
                    <option value="">Seleccionar...</option>
                    {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Puesto</label>
                  <input type="text" value={form.puesto} onChange={(e) => setForm({ ...form, puesto: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Horario</label>
                  <select value={form.horario_id} onChange={(e) => setForm({ ...form, horario_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none">
                    <option value="">Seleccionar...</option>
                    {horarios.map((h) => <option key={h.id} value={h.id}>{h.nombre} ({h.hora_entrada.slice(0,5)}–{h.hora_salida.slice(0,5)})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Método verificación</label>
                  <select value={form.metodo_verificacion} onChange={(e) => setForm({ ...form, metodo_verificacion: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none">
                    <option value="huella">Huella</option>
                    <option value="rostro">Rostro</option>
                    <option value="tarjeta">Tarjeta</option>
                    <option value="pin">PIN</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Fecha de ingreso</label>
                <input type="date" value={form.fecha_ingreso} onChange={(e) => setForm({ ...form, fecha_ingreso: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Notas</label>
                <textarea value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none" />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-700">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition">Cancelar</button>
              <button onClick={handleSave} disabled={saving || !form.full_name}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50 transition">
                <Save size={15} /> {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
