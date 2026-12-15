"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  Plus,
  Pencil,
  UserX,
  UserCheck,
  X,
  Save,
  Users,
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
  const [error, setError] = useState("");

  const fetchEmpleados = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterStatus !== "todos") params.set("status", filterStatus);
      if (filterDepto) params.set("departamento", filterDepto);
      if (search) params.set("q", search);
      const r = await fetch("/api/checador/empleados?" + params.toString());
      if (r.ok) {
        setEmpleados(await r.json());
      }
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterDepto, search]);

  const fetchCatalogos = useCallback(async () => {
    const [d, h] = await Promise.all([
      fetch("/api/checador/departamentos").then((r) => r.json()),
      fetch("/api/checador/horarios").then((r) => r.json()),
    ]);
    setDepartamentos(Array.isArray(d) ? d : []);
    setHorarios(Array.isArray(h) ? h : []);
  }, []);

  useEffect(() => { fetchCatalogos(); }, [fetchCatalogos]);
  useEffect(() => { fetchEmpleados(); }, [fetchEmpleados]);

  const openNew = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setError("");
    setShowModal(true);
  };

  const openEdit = (emp: Empleado) => {
    setForm({
      full_name: emp.full_name,
      numero_empleado: emp.numero_empleado || "",
      departamento_id: emp.departamento_id || "",
      puesto: emp.puesto || "",
      horario_id: emp.horario_id || "",
      hikvision_employee_id: emp.hikvision_employee_id || "",
      metodo_verificacion: emp.metodo_verificacion || "huella",
      fecha_ingreso: emp.fecha_ingreso || "",
      notas: emp.notas || "",
    });
    setEditingId(emp.id);
    setError("");
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.full_name.trim()) {
      setError("El nombre es obligatorio");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload: Record<string, unknown> = { ...form };
      if (!payload.departamento_id) payload.departamento_id = null;
      if (!payload.horario_id) payload.horario_id = null;
      if (!payload.fecha_ingreso) payload.fecha_ingreso = null;
      if (!payload.numero_empleado) payload.numero_empleado = null;
      if (!payload.hikvision_employee_id) payload.hikvision_employee_id = null;
      if (!payload.notas) payload.notas = null;

      let r: Response;
      if (editingId) {
        payload.id = editingId;
        r = await fetch("/api/checador/empleados", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        payload.status = "activo";
        r = await fetch("/api/checador/empleados", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      if (!r.ok) {
        const err = await r.json().catch(() => ({ error: "Error desconocido" }));
        setError(err.error || "Error al guardar");
        return;
      }
      setShowModal(false);
      fetchEmpleados();
    } finally {
      setSaving(false);
    }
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

  const activos = empleados.filter((e) => e.status === "activo").length;
  const inactivos = empleados.filter((e) => e.status === "inactivo").length;

  const metodoLabel: Record<string, string> = {
    huella: "Huella",
    facial: "Facial",
    tarjeta: "Tarjeta",
    otro: "Otro",
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Empleados del Checador</h1>
          <p className="text-sm text-slate-500">{activos} activos &middot; {inactivos} inactivos</p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus size={16} />
          Nuevo Empleado
        </button>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="text-2xl font-bold text-indigo-600">{empleados.length}</div>
          <div className="text-xs font-medium text-slate-500">Total</div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="text-2xl font-bold text-emerald-600">{activos}</div>
          <div className="text-xs font-medium text-slate-500">Activos</div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="text-2xl font-bold text-orange-500">{inactivos}</div>
          <div className="text-xs font-medium text-slate-500">Inactivos</div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="text-2xl font-bold text-violet-600">{departamentos.length}</div>
          <div className="text-xs font-medium text-slate-500">Departamentos</div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nombre..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <select
            value={filterDepto}
            onChange={(e) => setFilterDepto(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">Todos los departamentos</option>
            {departamentos.map((d) => (
              <option key={d.id} value={d.id}>{d.nombre}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="activo">Activos</option>
            <option value="inactivo">Inactivos</option>
            <option value="todos">Todos</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-400">Cargando...</div>
        ) : empleados.length === 0 ? (
          <div className="py-20 text-center text-slate-400">
            <Users size={40} className="mx-auto mb-3 text-slate-300" />
            <p className="font-medium">No hay empleados</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Empleado</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Departamento</th>
                  <th className="hidden px-4 py-3 md:table-cell">Puesto</th>
                  <th className="hidden px-4 py-3 md:table-cell">Horario</th>
                  <th className="hidden px-4 py-3 lg:table-cell">ID Hikvision</th>
                  <th className="hidden px-4 py-3 lg:table-cell">Verificaci&oacute;n</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {empleados.map((emp) => (
                  <tr key={emp.id} className="transition hover:bg-slate-50/50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{emp.full_name}</div>
                      <div className="text-xs text-slate-400">{emp.numero_empleado || "Sin número"}</div>
                    </td>
                    <td className="hidden px-4 py-3 text-slate-600 sm:table-cell">
                      {emp.checador_departamentos?.nombre || "—"}
                    </td>
                    <td className="hidden px-4 py-3 text-slate-600 md:table-cell">
                      {emp.puesto || "—"}
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      {emp.checador_horarios ? (
                        <div>
                          <div className="text-slate-600">{emp.checador_horarios.nombre}</div>
                          <div className="text-xs text-slate-400">{emp.checador_horarios.hora_entrada} - {emp.checador_horarios.hora_salida}</div>
                        </div>
                      ) : "—"}
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <span className="font-mono text-sm text-slate-500">{emp.hikvision_employee_id || "—"}</span>
                    </td>
                    <td className="hidden px-4 py-3 text-xs lg:table-cell">
                      {metodoLabel[emp.metodo_verificacion] || emp.metodo_verificacion}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        emp.status === "activo"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-600"
                      }`}>
                        {emp.status === "activo" ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEdit(emp)}
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600"
                          title="Editar"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          onClick={() => toggleStatus(emp)}
                          className={`rounded-lg p-2 transition ${
                            emp.status === "activo"
                              ? "text-slate-400 hover:bg-red-50 hover:text-red-600"
                              : "text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"
                          }`}
                          title={emp.status === "activo" ? "Desactivar" : "Activar"}
                        >
                          {emp.status === "activo" ? <UserX size={15} /> : <UserCheck size={15} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowModal(false)}>
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-800">
                {editingId ? "Editar Empleado" : "Nuevo Empleado"}
              </h3>
              <button onClick={() => setShowModal(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>
            )}

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-600">Nombre completo *</label>
                <input
                  type="text"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  placeholder="Nombre completo del empleado"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-600">No. Empleado</label>
                  <input
                    type="text"
                    value={form.numero_empleado}
                    onChange={(e) => setForm({ ...form, numero_empleado: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    placeholder="EMP-001"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-600">ID Hikvision</label>
                  <input
                    type="text"
                    value={form.hikvision_employee_id}
                    onChange={(e) => setForm({ ...form, hikvision_employee_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    placeholder="ID en el dispositivo"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-600">Departamento</label>
                  <select
                    value={form.departamento_id}
                    onChange={(e) => setForm({ ...form, departamento_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">Sin asignar</option>
                    {departamentos.map((d) => (
                      <option key={d.id} value={d.id}>{d.nombre}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-600">Puesto</label>
                  <input
                    type="text"
                    value={form.puesto}
                    onChange={(e) => setForm({ ...form, puesto: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    placeholder="Cargo o puesto"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-600">Horario</label>
                  <select
                    value={form.horario_id}
                    onChange={(e) => setForm({ ...form, horario_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">Sin asignar</option>
                    {horarios.map((h) => (
                      <option key={h.id} value={h.id}>{h.nombre} ({h.hora_entrada}-{h.hora_salida})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-600">Verificaci&oacute;n</label>
                  <select
                    value={form.metodo_verificacion}
                    onChange={(e) => setForm({ ...form, metodo_verificacion: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="huella">Huella digital</option>
                    <option value="facial">Reconocimiento facial</option>
                    <option value="tarjeta">Tarjeta</option>
                    <option value="otro">Otro</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-600">Fecha de ingreso</label>
                <input
                  type="date"
                  value={form.fecha_ingreso}
                  onChange={(e) => setForm({ ...form, fecha_ingreso: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-600">Notas</label>
                <textarea
                  value={form.notas}
                  onChange={(e) => setForm({ ...form, notas: e.target.value })}
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  placeholder="Notas adicionales..."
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
                onClick={handleSave}
                disabled={saving || !form.full_name.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Save size={16} />
                {saving ? "Guardando..." : editingId ? "Actualizar" : "Crear"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
