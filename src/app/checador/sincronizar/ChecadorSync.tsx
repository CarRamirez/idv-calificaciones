"use client";

import { useEffect, useState, useCallback } from "react";
import {
  RefreshCw,
  Clock,
  Server,
  Wifi,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Calendar,
  Download,
} from "lucide-react";

interface SyncLog {
  id: string;
  tipo: string;
  registros_nuevos: number;
  registros_duplicados: number;
  errores: number;
  detalles: Record<string, unknown>;
  created_at: string;
}

interface SyncResult {
  success: boolean;
  error?: string;
  totalEvents?: number;
  eventsFetched?: number;
  registrosNuevos?: number;
  registrosDuplicados?: number;
  sinMapear?: number;
}

interface ConnectionTest {
  ok: boolean;
  message: string;
  ip: string;
}

export default function ChecadorSync() {
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionTest | null>(null);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Set default dates: last 7 days
  useEffect(() => {
    const today = new Date();
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);
    setEndDate(today.toISOString().slice(0, 10));
    setStartDate(weekAgo.toISOString().slice(0, 10));
  }, []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/checador/sync");
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const testConnection = async () => {
    setTesting(true);
    setConnectionStatus(null);
    try {
      const res = await fetch("/api/checador/hikvision-sync");
      const data: ConnectionTest = await res.json();
      setConnectionStatus(data);
    } catch {
      setConnectionStatus({ ok: false, message: "Error de red", ip: "" });
    } finally {
      setTesting(false);
    }
  };

  const handleSync = async () => {
    if (!startDate || !endDate) return;
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await fetch("/api/checador/hikvision-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startDate, endDate }),
      });
      const data: SyncResult = await res.json();
      setSyncResult(data);
      if (data.success) {
        fetchLogs();
      }
    } catch {
      setSyncResult({ success: false, error: "Error de red al sincronizar" });
    } finally {
      setSyncing(false);
    }
  };

  // Quick presets
  const setPreset = (days: number) => {
    const today = new Date();
    const from = new Date(today);
    from.setDate(from.getDate() - days);
    setEndDate(today.toISOString().slice(0, 10));
    setStartDate(from.toISOString().slice(0, 10));
  };

  return (
    <div className="space-y-6">
      {/* Device Info */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <Server className="w-5 h-5 text-blue-600" />
            <h3 className="font-semibold text-gray-900 dark:text-white">Dispositivo Hikvision</h3>
          </div>
          <button
            onClick={testConnection}
            disabled={testing}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/50 disabled:opacity-50 transition-colors"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
            Probar conexión
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-gray-500 dark:text-gray-400">Modelo</span>
            <p className="font-medium text-gray-900 dark:text-white">DS-K1T320MFWX-B</p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400">IP configurada</span>
            <p className="font-medium text-gray-900 dark:text-white font-mono">
              {connectionStatus?.ip || process.env.NEXT_PUBLIC_HIKVISION_IP || "Env var"}
            </p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400">Estado</span>
            {connectionStatus ? (
              <p className={`font-medium flex items-center gap-1 ${connectionStatus.ok ? "text-green-600" : "text-red-600"}`}>
                {connectionStatus.ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                {connectionStatus.message}
              </p>
            ) : (
              <p className="text-gray-400">Sin probar</p>
            )}
          </div>
        </div>
      </div>

      {/* Sync Panel */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center gap-3 mb-4">
          <Calendar className="w-5 h-5 text-indigo-600" />
          <h3 className="font-semibold text-gray-900 dark:text-white">Sincronizar registros</h3>
        </div>

        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          Selecciona el rango de fechas para descargar los eventos de asistencia del checador. El dispositivo almacena hasta 100,000 eventos.
        </p>

        {/* Quick presets */}
        <div className="flex flex-wrap gap-2 mb-4">
          <button onClick={() => setPreset(1)} className="px-3 py-1 text-xs rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
            Hoy
          </button>
          <button onClick={() => setPreset(7)} className="px-3 py-1 text-xs rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
            Última semana
          </button>
          <button onClick={() => setPreset(30)} className="px-3 py-1 text-xs rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
            Último mes
          </button>
          <button onClick={() => setPreset(90)} className="px-3 py-1 text-xs rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
            Últimos 3 meses
          </button>
        </div>

        {/* Date inputs */}
        <div className="flex flex-col sm:flex-row gap-4 mb-4">
          <div className="flex-1">
            <label className="block text-sm text-gray-600 dark:text-gray-400 mb-1">Fecha inicio</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>
          <div className="flex-1">
            <label className="block text-sm text-gray-600 dark:text-gray-400 mb-1">Fecha fin</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Sync button */}
        <button
          onClick={handleSync}
          disabled={syncing || !startDate || !endDate}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {syncing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Sincronizando...
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              Sincronizar
            </>
          )}
        </button>

        {/* Sync Result */}
        {syncResult && (
          <div className={`mt-4 p-4 rounded-lg border ${
            syncResult.success
              ? "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800"
              : "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800"
          }`}>
            {syncResult.success ? (
              <div className="space-y-1">
                <p className="font-medium text-green-800 dark:text-green-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  Sincronización completada
                </p>
                <div className="text-sm text-green-700 dark:text-green-400 grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                  <div>
                    <span className="block text-xs opacity-75">Eventos totales</span>
                    <span className="font-semibold">{syncResult.totalEvents?.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-75">Descargados</span>
                    <span className="font-semibold">{syncResult.eventsFetched?.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-75">Nuevos</span>
                    <span className="font-semibold">{syncResult.registrosNuevos?.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-75">Duplicados</span>
                    <span className="font-semibold">{syncResult.registrosDuplicados?.toLocaleString()}</span>
                  </div>
                </div>
                {(syncResult.sinMapear || 0) > 0 && (
                  <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-1 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {syncResult.sinMapear} eventos sin empleado mapeado
                  </p>
                )}
              </div>
            ) : (
              <div>
                <p className="font-medium text-red-800 dark:text-red-300 flex items-center gap-2">
                  <XCircle className="w-4 h-4" />
                  Error en la sincronización
                </p>
                <p className="text-sm text-red-700 dark:text-red-400 mt-1">{syncResult.error}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sync History */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <Clock className="w-5 h-5 text-gray-600 dark:text-gray-400" />
            <h3 className="font-semibold text-gray-900 dark:text-white">Historial de sincronización</h3>
          </div>
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {logs.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">
            No hay registros de sincronización
          </p>
        ) : (
          <div className="space-y-3">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex items-start gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50"
              >
                <div className={`mt-0.5 ${log.errores > 0 && log.registros_nuevos === 0 ? "text-red-500" : "text-green-500"}`}>
                  {log.errores > 0 && log.registros_nuevos === 0 ? (
                    <XCircle className="w-4 h-4" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-medium text-gray-900 dark:text-white">
                      {log.tipo === "hikvision_direct" ? "Sync directa" : log.tipo}
                    </span>
                    <span className="text-gray-400 text-xs">
                      {new Date(log.created_at).toLocaleString("es-MX")}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 mt-1 text-xs text-gray-500 dark:text-gray-400">
                    <span>+{log.registros_nuevos} nuevos</span>
                    <span>{log.registros_duplicados} duplicados</span>
                    {log.errores > 0 && (
                      <span className="text-yellow-600 dark:text-yellow-400">{log.errores} errores</span>
                    )}
                    {log.detalles?.startDate ? (
                      <span>
                        {String(log.detalles.startDate)} → {String(log.detalles.endDate)}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
