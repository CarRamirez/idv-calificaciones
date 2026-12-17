"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";

type Evento = {
  id: string;
  fecha_inicio: string;
  fecha_fin: string | null;
  titulo: string;
  descripcion: string | null;
  tipo: string;
};

const TIPO_LABELS: Record<string, string> = {
  vacaciones: "Vacaciones / receso",
  suspension: "Suspensión / asueto",
  consejo_tecnico: "Consejo Técnico",
  entrega: "Entrega",
  otro: "Otro",
};

const TIPO_COLORS: Record<string, string> = {
  vacaciones: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  suspension: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  consejo_tecnico: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  entrega: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  otro: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const DIAS_SEMANA = ["L", "M", "M", "J", "V", "S", "D"];

function formatFecha(inicio: string, fin: string | null): string {
  const d1 = new Date(inicio + "T12:00:00");
  const day1 = d1.getDate();
  const mes1 = MESES[d1.getMonth()];
  const yr1 = d1.getFullYear();
  if (!fin) return `${day1} ${mes1} ${yr1}`;
  const d2 = new Date(fin + "T12:00:00");
  const day2 = d2.getDate();
  const mes2 = MESES[d2.getMonth()];
  const yr2 = d2.getFullYear();
  if (mes1 === mes2 && yr1 === yr2) return `${day1}–${day2} ${mes1} ${yr1}`;
  if (yr1 === yr2) return `${day1} ${mes1} – ${day2} ${mes2} ${yr1}`;
  return `${day1} ${mes1} ${yr1} – ${day2} ${mes2} ${yr2}`;
}

function isDateInRange(date: Date, inicio: string, fin: string | null): boolean {
  const ds = date.toISOString().slice(0, 10);
  if (!fin) return ds === inicio;
  return ds >= inicio && ds <= fin;
}

function getEventColor(tipo: string): string {
  if (tipo === "vacaciones") return "bg-teal-400 dark:bg-teal-600";
  if (tipo === "suspension") return "bg-red-400 dark:bg-red-600";
  if (tipo === "consejo_tecnico") return "bg-blue-400 dark:bg-blue-600";
  if (tipo === "entrega") return "bg-amber-400 dark:bg-amber-600";
  return "bg-slate-400 dark:bg-slate-600";
}

type CalendarioProps = {
  isAdmin: boolean;
  initialEvents: Evento[];
};

export default function CalendarioCliente({ isAdmin, initialEvents }: CalendarioProps) {
  const [eventos, setEventos] = useState<Evento[]>(initialEvents);
  const [showPast, setShowPast] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());

  // Form state
  const [form, setForm] = useState({ fecha_inicio: "", fecha_fin: "", titulo: "", descripcion: "", tipo: "otro" });

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = today.toISOString().slice(0, 10);

  const filteredEvents = showPast
    ? eventos
    : eventos.filter((e) => (e.fecha_fin || e.fecha_inicio) >= todayStr);

  async function handleAdd() {
    if (!form.fecha_inicio || !form.titulo) return;
    setLoading(true);
    const res = await fetch("/api/calendario", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      const ev = await res.json();
      setEventos((prev) => [...prev, ev].sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio)));
      setForm({ fecha_inicio: "", fecha_fin: "", titulo: "", descripcion: "", tipo: "otro" });
      setShowForm(false);
    }
    setLoading(false);
  }

  async function handleDelete(id: string) {
    if (!confirm("¿Eliminar este evento del calendario?")) return;
    const res = await fetch(`/api/calendario?id=${id}`, { method: "DELETE" });
    if (res.ok) setEventos((prev) => prev.filter((e) => e.id !== id));
  }

  // Calendar grid
  const firstDay = new Date(calYear, calMonth, 1);
  const lastDay = new Date(calYear, calMonth + 1, 0);
  const startDow = (firstDay.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = lastDay.getDate();

  const calDays: (number | null)[] = [];
  for (let i = 0; i < startDow; i++) calDays.push(null);
  for (let d = 1; d <= daysInMonth; d++) calDays.push(d);

  function prevMonth() {
    if (calMonth === 0) { setCalMonth(11); setCalYear((y) => y - 1); }
    else setCalMonth((m) => m - 1);
  }
  function nextMonth() {
    if (calMonth === 11) { setCalMonth(0); setCalYear((y) => y + 1); }
    else setCalMonth((m) => m + 1);
  }

  const monthName = new Date(calYear, calMonth).toLocaleDateString("es-MX", { month: "long" });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* ── Mini calendario ── */}
      <div className="lg:col-span-1">
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
              Calendario
            </h3>
          </div>
          <div className="flex items-center justify-between mb-2">
            <button onClick={prevMonth} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            </button>
            <span className="text-sm font-medium capitalize">{monthName} {calYear}</span>
            <button onClick={nextMonth} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
            {DIAS_SEMANA.map((d, i) => (
              <div key={i} className="font-medium text-slate-400 dark:text-slate-500 py-1">{d}</div>
            ))}
            {calDays.map((day, i) => {
              if (day === null) return <div key={`e${i}`} />;
              const date = new Date(calYear, calMonth, day);
              const isToday = date.toISOString().slice(0, 10) === todayStr;
              const isWeekend = date.getDay() === 0 || date.getDay() === 6;
              const matchedEvents = eventos.filter((e) => isDateInRange(date, e.fecha_inicio, e.fecha_fin));
              const hasEvent = matchedEvents.length > 0;
              const eventColor = hasEvent ? getEventColor(matchedEvents[0].tipo) : "";
              return (
                <div
                  key={day}
                  className={`relative py-1 rounded text-xs cursor-default transition-colors
                    ${isToday ? "ring-2 ring-primary-500 font-bold" : ""}
                    ${isWeekend ? "text-slate-400 dark:text-slate-500" : "text-slate-700 dark:text-slate-300"}
                    ${hasEvent ? `${eventColor} !text-white font-semibold` : "hover:bg-slate-100 dark:hover:bg-slate-700"}
                  `}
                  title={hasEvent ? matchedEvents.map((e) => e.titulo).join(", ") : undefined}
                >
                  {day}
                </div>
              );
            })}
          </div>
          {/* Leyenda */}
          <div className="mt-3 space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500"><span className="w-2 h-2 rounded-full bg-teal-400" /> Vacaciones</div>
            <div className="flex items-center gap-2 text-xs text-slate-500"><span className="w-2 h-2 rounded-full bg-red-400" /> Suspensión</div>
            <div className="flex items-center gap-2 text-xs text-slate-500"><span className="w-2 h-2 rounded-full bg-blue-400" /> Consejo Técnico</div>
          </div>
        </div>
      </div>

      {/* ── Lista de eventos ── */}
      <div className="lg:col-span-2">
        <div className="card p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                Calendario escolar
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">Precargado con el calendario 2026-2027 de la SEG. Cada fecha avisa en la campana de notificaciones una semana antes.</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
                <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} className="rounded border-slate-300 text-primary-600 focus:ring-primary-500" />
                Ver fechas pasadas
              </label>
              {isAdmin && (
                <button
                  onClick={() => setShowForm(!showForm)}
                  className="btn-primary text-xs flex items-center gap-1"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                  Agregar
                </button>
              )}
            </div>
          </div>

          {/* Form */}
          {showForm && isAdmin && (
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 mb-4 space-y-3 animate-fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Fecha inicio *</label>
                  <input type="date" value={form.fecha_inicio} onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value })} className="mt-1 input-field w-full" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Fecha fin (opcional)</label>
                  <input type="date" value={form.fecha_fin} onChange={(e) => setForm({ ...form, fecha_fin: e.target.value })} className="mt-1 input-field w-full" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Título *</label>
                  <input type="text" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="mt-1 input-field w-full" placeholder="Nombre del evento" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Tipo</label>
                  <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="mt-1 input-field w-full">
                    {Object.entries(TIPO_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Descripción (opcional)</label>
                <input type="text" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} className="mt-1 input-field w-full" placeholder="Detalles adicionales" />
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowForm(false)} className="btn-secondary text-xs">Cancelar</button>
                <button onClick={handleAdd} disabled={loading || !form.fecha_inicio || !form.titulo} className="btn-primary text-xs disabled:opacity-50">
                  {loading ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </div>
          )}

          {/* Event list */}
          <div className="space-y-2">
            {filteredEvents.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">No hay eventos próximos</p>
            ) : (
              filteredEvents.map((e) => (
                <div key={e.id} className="flex items-start gap-3 py-3 border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                  <div className="min-w-[140px] text-sm font-medium text-slate-700 dark:text-slate-300">
                    {formatFecha(e.fecha_inicio, e.fecha_fin)}
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${TIPO_COLORS[e.tipo] || TIPO_COLORS.otro}`}>
                    {TIPO_LABELS[e.tipo] || e.tipo}
                  </span>
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e.titulo}</span>
                    {e.descripcion && (
                      <span className="text-xs text-slate-400 ml-1.5">· {e.descripcion}</span>
                    )}
                  </div>
                  {isAdmin && (
                    <button onClick={() => handleDelete(e.id)} className="text-slate-300 hover:text-red-500 transition-colors flex-shrink-0" title="Eliminar">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
