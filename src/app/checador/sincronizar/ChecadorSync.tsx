"use client";

import { useEffect, useState } from "react";
import { RefreshCw, CheckCircle, XCircle, Clock, Server, Wifi, Download, Upload, Info } from "lucide-react";

interface SyncLog {
  id: string;
  tipo: string;
  registros_procesados: number;
  status: string;
  mensaje: string | null;
  created_at: string;
}

export default function ChecadorSync() {
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch sync logs — using supabase client directly since we don't have a specific API
    const fetchLogs = async () => {
      const res = await fetch("/api/checador/registros?desde=2020-01-01&hasta=2099-12-31");
      // For now, we'll show the sync status page with instructions
      setLoading(false);
    };
    fetchLogs();
  }, []);

  const DEVICE_IP = "10.10.50.12";

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <RefreshCw className="text-indigo-500" size={28} /> Sincronización
        </h1>
        <p className="text-sm text-slate-500 mt-1">Estado de conexión con el terminal Hikvision</p>
      </div>

      {/* Device info card */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 flex items-center justify-center shrink-0">
            <Server size={24} className="text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-bold text-slate-800 dark:text-white">Terminal Hikvision</h2>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <Wifi size={14} className="text-slate-400" />
                <span className="text-slate-600 dark:text-slate-300">IP: <code className="bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 rounded text-xs font-mono">{DEVICE_IP}</code></span>
              </div>
              <div className="flex items-center gap-2">
                <Clock size={14} className="text-slate-400" />
                <span className="text-slate-600 dark:text-slate-300">Protocolo: ISAPI (HTTP Digest Auth)</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* How it works */}
      <div className="bg-indigo-50 dark:bg-indigo-500/10 rounded-2xl border border-indigo-200 dark:border-indigo-500/20 p-6">
        <h3 className="font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-2 mb-3">
          <Info size={18} /> ¿Cómo funciona la sincronización?
        </h3>
        <div className="space-y-3 text-sm text-indigo-700 dark:text-indigo-300">
          <p>El puente de sincronización es un script Python que corre en una computadora conectada a la red de la escuela. Este se encarga de:</p>
          <div className="grid gap-2 ml-1">
            <div className="flex items-start gap-2">
              <Download size={14} className="mt-0.5 shrink-0" />
              <span><strong>Descargar registros</strong> — Lee los eventos de checada del terminal Hikvision y los guarda en la base de datos de Mnemósine.</span>
            </div>
            <div className="flex items-start gap-2">
              <Upload size={14} className="mt-0.5 shrink-0" />
              <span><strong>Subir empleados</strong> — Envía nuevos empleados registrados aquí hacia el dispositivo Hikvision.</span>
            </div>
            <div className="flex items-start gap-2">
              <RefreshCw size={14} className="mt-0.5 shrink-0" />
              <span><strong>Sincronización automática</strong> — Se ejecuta cada 5 minutos automáticamente mientras el script esté corriendo.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Setup instructions */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <h3 className="font-bold text-slate-800 dark:text-white mb-3">Configuración del puente</h3>
        <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <p>Para instalar el puente en una computadora de la escuela:</p>
          <div className="bg-slate-900 rounded-xl p-4 text-green-400 font-mono text-xs space-y-1 overflow-x-auto">
            <p className="text-slate-500"># 1. Instalar dependencias</p>
            <p>pip install requests supabase python-dotenv</p>
            <p className="text-slate-500 mt-2"># 2. Configurar variables de entorno (.env)</p>
            <p>HIKVISION_IP=10.10.50.12</p>
            <p>HIKVISION_USER=admin</p>
            <p>HIKVISION_PASS=****</p>
            <p>SUPABASE_URL=https://jguyibebygpjettwvhcx.supabase.co</p>
            <p>SUPABASE_KEY=tu_service_role_key</p>
            <p className="text-slate-500 mt-2"># 3. Ejecutar el puente</p>
            <p>python hikvision_bridge.py</p>
          </div>
          <p className="text-xs text-slate-400 mt-2">El script se proporcionará por separado. Debe ejecutarse en una máquina con acceso a la red WiFi donde está el checador.</p>
        </div>
      </div>

      {/* Sync log */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700">
          <h3 className="font-bold text-slate-800 dark:text-white">Log de Sincronización</h3>
        </div>
        <div className="p-6 text-center text-slate-400 text-sm py-12">
          No hay registros de sincronización aún. Aparecerán aquí una vez que el puente esté ejecutándose.
        </div>
      </div>
    </div>
  );
}
