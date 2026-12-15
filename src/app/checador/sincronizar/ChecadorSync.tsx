"use client";

import { useEffect, useState, useCallback } from "react";
import {
  RefreshCw,
  Clock,
  Server,
  Wifi,
  Download,
  Upload,
  Info,
  CheckCircle2,
  XCircle,
  FileText,
} from "lucide-react";

interface SyncLog {
  id: string;
  tipo: string;
  registros_nuevos: number;
  registros_actualizados: number;
  estado: string;
  detalles: Record<string, unknown> | string | null;
  created_at: string;
}

export default function ChecadorSync() {
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/checador/sync");
      if (r.ok) {
        setLogs(await r.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const parseDetalles = (det: Record<string, unknown> | string | null) => {
    if (!det) return null;
    if (typeof det === "string") {
      try { return JSON.parse(det); } catch { return null; }
    }
    return det;
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-800">
            <RefreshCw className="text-indigo-500" size={28} /> Sincronizaci&oacute;n
          </h1>
          <p className="mt-1 text-sm text-slate-500">Estado de conexi&oacute;n con el terminal Hikvision</p>
        </div>
        <button
          onClick={fetchLogs}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700"
        >
          <RefreshCw size={16} />
          Actualizar
        </button>
      </div>

      {/* Device info card */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-100">
            <Server size={24} className="text-indigo-600" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-bold text-slate-800">Terminal Hikvision DS-K1T320MFWX-B</h2>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <Wifi size={14} className="text-slate-400" />
                <span className="text-slate-600">IP: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">10.10.50.12</code></span>
              </div>
              <div className="flex items-center gap-2">
                <Clock size={14} className="text-slate-400" />
                <span className="text-slate-600">Protocolo: ISAPI (HTTP Digest Auth)</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* How it works */}
      <div className="rounded-2xl bg-indigo-50 p-6 ring-1 ring-indigo-200">
        <h3 className="mb-3 flex items-center gap-2 font-bold text-indigo-800">
          <Info size={18} /> &iquest;C&oacute;mo funciona la sincronizaci&oacute;n?
        </h3>
        <div className="space-y-3 text-sm text-indigo-700">
          <p>El puente de sincronizaci&oacute;n es un script Python que corre en una computadora conectada a la red de la escuela:</p>
          <div className="ml-1 grid gap-2">
            <div className="flex items-start gap-2">
              <Download size={14} className="mt-0.5 shrink-0" />
              <span><strong>Descargar registros</strong> &mdash; Lee los eventos de checada del terminal Hikvision y los guarda en Mnem&oacute;sine.</span>
            </div>
            <div className="flex items-start gap-2">
              <Upload size={14} className="mt-0.5 shrink-0" />
              <span><strong>Subir empleados</strong> &mdash; Env&iacute;a nuevos empleados registrados aqu&iacute; hacia el dispositivo Hikvision.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Setup instructions */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h3 className="mb-3 font-bold text-slate-800">Configuraci&oacute;n del puente</h3>
        <div className="space-y-3 text-sm text-slate-600">
          <p>Para sincronizar desde una computadora de la escuela:</p>
          <div className="space-y-1 overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-xs text-green-400">
            <p className="text-slate-500"># 1. Crear archivo .env</p>
            <p>HIKVISION_IP=10.10.50.12</p>
            <p>HIKVISION_USER=admin</p>
            <p>HIKVISION_PASS=****</p>
            <p>SUPABASE_URL=https://jguyibebygpjettwvhcx.supabase.co</p>
            <p>SUPABASE_KEY=&lt;anon_key&gt;</p>
            <p className="mt-2 text-slate-500"># 2. Ejecutar sync</p>
            <p>python hikvision_bridge_v3.py</p>
            <p className="mt-2 text-slate-500"># Opciones:</p>
            <p>python hikvision_bridge_v3.py --days 7  # Ultimos 7 dias</p>
            <p>python hikvision_bridge_v3.py --all      # Todos</p>
            <p>python hikvision_bridge_v3.py --test     # Solo probar conexion</p>
          </div>
        </div>
      </div>

      {/* Sync log */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="flex items-center gap-2 font-bold text-slate-800">
            <FileText size={18} className="text-slate-400" />
            Log de Sincronizaci&oacute;n
          </h3>
        </div>
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">Cargando...</div>
        ) : logs.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            No hay registros de sincronizaci&oacute;n a&uacute;n. Aparecer&aacute;n aqu&iacute; una vez que el puente se ejecute.
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {logs.map((log) => {
              const det = parseDetalles(log.detalles);
              return (
                <div key={log.id} className="flex items-start gap-3 px-6 py-4">
                  {log.estado === "completado" ? (
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-500" />
                  ) : (
                    <XCircle size={18} className="mt-0.5 shrink-0 text-red-500" />
                  )}
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-800">
                        {log.registros_nuevos} registros nuevos
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                        {log.tipo}
                      </span>
                    </div>
                    {det && (
                      <p className="mt-0.5 text-xs text-slate-400">
                        {det.total_eventos && `${det.total_eventos} eventos procesados`}
                        {det.duplicados ? ` · ${det.duplicados} duplicados` : ""}
                        {det.sin_empleado ? ` · ${det.sin_empleado} sin empleado` : ""}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-400">{formatDate(log.created_at)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
