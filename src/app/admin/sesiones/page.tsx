"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import Link from "next/link";

type LoginLog = {
  id: string;
  user_id: string;
  email: string;
  role: string;
  ip_address: string;
  user_agent: string;
  city: string | null;
  region: string | null;
  country: string | null;
  logged_in_at: string;
};

type UserStats = {
  email: string;
  role: string;
  total_logins: number;
  last_login: string;
  last_ip: string;
  last_location: string;
};

const ADMIN_ROLES = ["superadmin", "admin"];

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Mexico_City",
  });
}

function formatRelative(iso: string): string {
  const now = new Date();
  const d = new Date(iso);
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Justo ahora";
  if (diffMins < 60) return `Hace ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Hace ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `Hace ${diffDays}d`;
  return formatDate(iso);
}

function getRoleBadge(role: string): string {
  switch (role) {
    case "superadmin": return "bg-red-100 text-red-700";
    case "admin": return "bg-purple-100 text-purple-700";
    case "direccion": return "bg-amber-100 text-amber-700";
    case "secretaria": return "bg-teal-100 text-teal-700";
    case "profesor": return "bg-blue-100 text-blue-700";
    case "visor": return "bg-slate-100 text-slate-600";
    default: return "bg-slate-100 text-slate-500";
  }
}

function getRoleLabel(role: string): string {
  switch (role) {
    case "superadmin": return "Superadmin";
    case "admin": return "Admin";
    case "direccion": return "Dirección";
    case "secretaria": return "Secretaría";
    case "profesor": return "Profesor";
    case "visor": return "Visor";
    default: return role;
  }
}

function parseDevice(ua: string): string {
  if (/iPhone|iPad/.test(ua)) return "📱 iOS";
  if (/Android/.test(ua)) return "📱 Android";
  if (/Windows/.test(ua)) return "💻 Windows";
  if (/Mac/.test(ua)) return "💻 macOS";
  if (/Linux/.test(ua)) return "🖥️ Linux";
  return "🌐 Otro";
}

function parseBrowser(ua: string): string {
  if (/Edg\//.test(ua)) return "Edge";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Safari\//.test(ua) && !/Chrome/.test(ua)) return "Safari";
  return "Otro";
}

export default function SesionesPage() {
  const router = useRouter();
  const [userName, setUserName] = useState("");
  const [userRole, setUserRole] = useState("");
  const [logs, setLogs] = useState<LoginLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filterUser, setFilterUser] = useState("");

  const fetchData = useCallback(async () => {
    const supabase = createBrowserSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push("/login"); return; }

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, role")
      .eq("id", user.id)
      .single();
    if (!profile || !ADMIN_ROLES.includes(profile.role)) { router.push("/dashboard"); return; }

    setUserName(profile.full_name);
    setUserRole(profile.role);

    const res = await fetch("/api/admin/sesiones");
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs || []);
    }
    setLoading(false);
  }, [router]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleDelete = async (ids: string[] | "all") => {
    if (ids === "all") {
      setClearingAll(true);
    } else {
      setDeleting(ids[0]);
    }
    const res = await fetch("/api/admin/sesiones", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    if (res.ok) {
      if (ids === "all") {
        setLogs([]);
        setSelected(new Set());
      } else {
        setLogs(prev => prev.filter(l => !ids.includes(l.id)));
        setSelected(prev => {
          const next = new Set(prev);
          ids.forEach(id => next.delete(id));
          return next;
        });
      }
    }
    setDeleting(null);
    setClearingAll(false);
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selected.size === filteredLogs.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filteredLogs.map(l => l.id)));
    }
  };

  // Stats
  const statsMap: Record<string, UserStats> = {};
  logs.forEach((log) => {
    if (!statsMap[log.email]) {
      const locationParts = [log.city, log.region, log.country].filter(Boolean);
      statsMap[log.email] = {
        email: log.email,
        role: log.role,
        total_logins: 0,
        last_login: log.logged_in_at,
        last_ip: log.ip_address,
        last_location: locationParts.length > 0 ? locationParts.join(", ") : "—",
      };
    }
    statsMap[log.email].total_logins++;
  });
  const userStats = Object.values(statsMap).sort(
    (a, b) => new Date(b.last_login).getTime() - new Date(a.last_login).getTime()
  );

  const uniqueEmails = [...new Set(logs.map(l => l.email))].sort();
  const filteredLogs = filterUser ? logs.filter(l => l.email === filterUser) : logs;

  if (loading) {
    return (
      <Navbar userName="" userRole="">
        <main className="page-content max-w-6xl animate-fade-in">
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
          </div>
        </main>
      </Navbar>
    );
  }

  return (
    <Navbar userName={userName} userRole={userRole}>
      <main className="page-content max-w-6xl animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Registro de Sesiones
            </h1>
            <p className="text-sm text-slate-500">
              {logs.length} registros totales · {userStats.length} usuarios
            </p>
          </div>
          <div className="flex items-center gap-2">
            {logs.length > 0 && (
              <button
                onClick={() => {
                  if (confirm("¿Limpiar TODOS los registros de sesiones? Esta acción no se puede deshacer.")) {
                    handleDelete("all");
                  }
                }}
                disabled={clearingAll}
                className="btn-secondary text-sm text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                {clearingAll ? "Limpiando..." : "🗑️ Limpiar todo"}
              </button>
            )}
            <Link href="/dashboard" className="btn-secondary text-sm">
              ← Volver
            </Link>
          </div>
        </div>

        {/* Resumen por usuario */}
        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
          Resumen por usuario
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-8">
          {userStats.map((u) => (
            <div
              key={u.email}
              className={`card p-4 cursor-pointer transition-all hover:ring-2 hover:ring-primary-200 ${
                filterUser === u.email ? "ring-2 ring-primary-500" : ""
              }`}
              onClick={() => setFilterUser(filterUser === u.email ? "" : u.email)}
            >
              <div className="flex items-start justify-between mb-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {u.email}
                  </p>
                </div>
                <span className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${getRoleBadge(u.role)}`}>
                  {getRoleLabel(u.role)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <div>
                  <p className="text-xs text-slate-400">Conexiones</p>
                  <p className="text-lg font-bold text-primary-600">{u.total_logins}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Última IP</p>
                  <p className="text-xs font-mono text-slate-600 mt-1">{u.last_ip}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-slate-400">Último acceso</p>
                  <p className="text-xs text-slate-600 mt-0.5">{formatDate(u.last_login)}</p>
                </div>
                {u.last_location !== "—" && (
                  <div className="col-span-2">
                    <p className="text-xs text-slate-400">Ubicación</p>
                    <p className="text-xs text-slate-600 mt-0.5">{u.last_location}</p>
                  </div>
                )}
              </div>
            </div>
          ))}
          {userStats.length === 0 && (
            <div className="col-span-full card p-8 text-center text-slate-500 text-sm">
              No hay registros de sesiones aún.
            </div>
          )}
        </div>

        {/* Controls for detailed log */}
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest">
            {filterUser ? `Sesiones de ${filterUser}` : "Todas las sesiones"}
            {filterUser && (
              <button onClick={() => setFilterUser("")} className="ml-2 text-primary-600 normal-case font-medium hover:underline">
                (ver todas)
              </button>
            )}
          </h2>
          <div className="flex items-center gap-2">
            {selected.size > 0 && (
              <button
                onClick={() => handleDelete([...selected])}
                className="text-xs text-red-600 hover:text-red-700 font-medium"
              >
                Eliminar {selected.size} seleccionado{selected.size !== 1 ? "s" : ""}
              </button>
            )}
            {filteredLogs.length > 0 && (
              <button onClick={toggleSelectAll} className="text-xs text-slate-500 hover:text-slate-700 font-medium">
                {selected.size === filteredLogs.length ? "Deseleccionar" : "Seleccionar"} todos
              </button>
            )}
          </div>
        </div>

        {/* Cards for each session */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredLogs.map((log) => {
            const locationParts = [log.city, log.region, log.country].filter(Boolean);
            const location = locationParts.length > 0 ? locationParts.join(", ") : null;
            const isSelected = selected.has(log.id);
            const isDeleting = deleting === log.id;

            return (
              <div
                key={log.id}
                className={`card p-4 transition-all ${
                  isSelected ? "ring-2 ring-red-300 bg-red-50/50" : ""
                } ${isDeleting ? "opacity-50" : ""}`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(log.id)}
                      className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">{log.email}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{formatRelative(log.logged_in_at)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${getRoleBadge(log.role)}`}>
                      {getRoleLabel(log.role)}
                    </span>
                    <button
                      onClick={() => handleDelete([log.id])}
                      disabled={isDeleting}
                      className="p-1 text-slate-300 hover:text-red-500 transition-colors"
                      title="Eliminar"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="text-slate-400 w-4 text-center">🕐</span>
                    <span>{formatDate(log.logged_in_at)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="text-slate-400 w-4 text-center">🌐</span>
                    <span className="font-mono">{log.ip_address}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="text-slate-400 w-4 text-center">💻</span>
                    <span>{parseBrowser(log.user_agent)} · {parseDevice(log.user_agent)}</span>
                  </div>
                  {location && (
                    <div className="flex items-center gap-2 text-slate-500">
                      <span className="text-slate-400 w-4 text-center">📍</span>
                      <span>{location}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {filteredLogs.length === 0 && (
            <div className="col-span-full card p-8 text-center text-slate-500 text-sm">
              {filterUser ? "Sin sesiones para este usuario." : "Sin registros aún."}
            </div>
          )}
        </div>
      </main>
    </Navbar>
  );
}
