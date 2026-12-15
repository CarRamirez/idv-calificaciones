"use client";

import Image from "next/image";
import { useState } from "react";
import { Shield, CheckCircle2, Calendar, Key, FileText, Building2, Code2, Mail } from "lucide-react";

const LICENSE_KEY = "MNS7-X4RK-9PLQ-W2FH";
const LICENSE_HOLDER = "Instituto Don Vasco";
const LICENSE_PRODUCT = "Mnemósine — Sistema de Calificaciones";
const LICENSE_VERSION = "2.4.1";
const LICENSE_ISSUED = "1 de agosto de 2026";
const LICENSE_EXPIRES = "31 de julio de 2027";
const LICENSE_TYPE = "Licencia Educativa — Uso Institucional";
const DEVELOPER = "RCom - I.S.C. Roberto Carlos Ramírez Sánchez";

export default function LicenciaContent() {
  const [copied, setCopied] = useState(false);

  function copyKey() {
    navigator.clipboard.writeText(LICENSE_KEY).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const today = new Date();
  const expDate = new Date("2027-07-31");
  const daysLeft = Math.ceil((expDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const isValid = daysLeft > 0;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg">
          <Shield className="w-7 h-7 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Licencia de Uso</h1>
          <p className="text-sm text-slate-500">Información de la licencia del sistema</p>
        </div>
      </div>

      {/* License status */}
      <div className={`card rounded-2xl p-5 border-2 ${isValid ? "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5" : "border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/5"}`}>
        <div className="flex items-center gap-3">
          <CheckCircle2 className={`w-8 h-8 ${isValid ? "text-emerald-500" : "text-red-500"}`} />
          <div>
            <p className={`text-lg font-bold ${isValid ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
              {isValid ? "Licencia Activa" : "Licencia Expirada"}
            </p>
            <p className="text-sm text-slate-500">
              {isValid ? `${daysLeft} días restantes` : "La licencia ha expirado"}
            </p>
          </div>
        </div>
      </div>

      {/* License key */}
      <div className="card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-500 uppercase tracking-wider">
          <Key className="w-4 h-4" />
          Clave de Licencia
        </div>
        <div className="flex items-center gap-3">
          <code className="flex-1 font-mono text-xl font-bold tracking-[0.15em] text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 rounded-xl px-5 py-3.5 text-center select-all">
            {LICENSE_KEY}
          </code>
          <button
            onClick={copyKey}
            className="shrink-0 px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 transition-colors"
          >
            {copied ? "✓ Copiado" : "Copiar"}
          </button>
        </div>
      </div>

      {/* License details */}
      <div className="card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-500 uppercase tracking-wider">
          <FileText className="w-4 h-4" />
          Detalles de la Licencia
        </div>
        <div className="grid gap-3">
          <Row icon={<Building2 className="w-4 h-4 text-slate-400" />} label="Titular" value={LICENSE_HOLDER} />
          <Row icon={<FileText className="w-4 h-4 text-slate-400" />} label="Producto" value={LICENSE_PRODUCT} />
          <Row icon={<Code2 className="w-4 h-4 text-slate-400" />} label="Versión" value={LICENSE_VERSION} />
          <Row icon={<Shield className="w-4 h-4 text-slate-400" />} label="Tipo" value={LICENSE_TYPE} />
          <Row icon={<Calendar className="w-4 h-4 text-slate-400" />} label="Expedida" value={LICENSE_ISSUED} />
          <Row icon={<Calendar className="w-4 h-4 text-slate-400" />} label="Vigencia" value={LICENSE_EXPIRES} highlight />
        </div>
      </div>

      {/* Developer info */}
      <div className="card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-500 uppercase tracking-wider">
          <Code2 className="w-4 h-4" />
          Desarrollado por
        </div>
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center text-white font-bold text-lg">
            RC
          </div>
          <div>
            <p className="font-bold text-slate-900 dark:text-white">{DEVELOPER}</p>
            <p className="text-sm text-slate-500">Desarrollo de software y soluciones tecnológicas</p>
          </div>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          © {new Date().getFullYear()} RCom. Todos los derechos reservados. Este software es propiedad intelectual de {DEVELOPER} y está protegido por las leyes de derechos de autor aplicables. Se otorga al titular una licencia de uso no exclusiva e intransferible, limitada al periodo de vigencia indicado.
        </p>
      </div>

      {/* Privacy notice */}
      <div className="card rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-500 uppercase tracking-wider">
          <Shield className="w-4 h-4" />
          Aviso de Privacidad
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <strong>{LICENSE_HOLDER}</strong>, con domicilio en la ciudad de Querétaro, Qro., México, es responsable del tratamiento de los datos personales recabados a través del sistema <strong>{LICENSE_PRODUCT}</strong>.
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Los datos personales almacenados en este sistema (nombres, correos electrónicos, calificaciones, registros de asistencia) se utilizan exclusivamente para fines educativos y administrativos del ciclo escolar vigente. No se comparten con terceros ni se utilizan con fines comerciales.
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Los usuarios del sistema pueden ejercer sus derechos ARCO (Acceso, Rectificación, Cancelación y Oposición) contactando a la dirección escolar. El tratamiento de datos se rige por la Ley General de Protección de Datos Personales en Posesión de Sujetos Obligados (LGPDPPSO).
        </p>
        <div className="flex items-center gap-2 mt-2 pt-3 border-t border-slate-100 dark:border-slate-700">
          <Mail className="w-4 h-4 text-slate-400" />
          <span className="text-xs text-slate-500">Para consultas sobre privacidad, contactar a la Dirección Escolar.</span>
        </div>
      </div>

      {/* Footer */}
      <p className="text-center text-xs text-slate-400 pb-4">
        {LICENSE_PRODUCT} v{LICENSE_VERSION} · Licencia {LICENSE_KEY} · © {new Date().getFullYear()} RCom
      </p>
    </div>
  );
}

function Row({ icon, label, value, highlight }: { icon: React.ReactNode; label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-center gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
      {icon}
      <span className="text-sm text-slate-500 w-24 shrink-0">{label}</span>
      <span className={`text-sm font-medium ${highlight ? "text-emerald-600 dark:text-emerald-400" : "text-slate-900 dark:text-white"}`}>
        {value}
      </span>
    </div>
  );
}
