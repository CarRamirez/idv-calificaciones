"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface PeriodInfo {
  id: string;
  period_number: number;
  name: string;
  is_open: boolean;
  effectively_open: boolean;
  open_date: string | null;
  close_date: string | null;
  capture: { entered: number; total: number };
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    timeZone: "America/Mexico_City",
  });
}

export default function PeriodsTimeline() {
  const [periods, setPeriods] = useState<PeriodInfo[]>([]);
  const [activePeriod, setActivePeriod] = useState<{ period_number: number; name: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard/stats")
      .then((r) => r.json())
      .then((data) => {
        setPeriods(data.periodsTimeline || []);
        setActivePeriod(data.activePeriod || null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="card p-4 animate-pulse">
        <div className="h-4 bg-slate-200 rounded w-40 mb-3" />
        <div className="flex gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-slate-100 rounded-lg flex-1" />
          ))}
        </div>
      </div>
    );
  }

  if (periods.length === 0) return null;

  return (
    <div className="card p-4">
      <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
        <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
        </svg>
        Periodos de evaluación
        <span className="text-[10px] text-slate-400 font-normal ml-1">— clic para ver detalle</span>
      </h3>

      {/* Responsive grid: 2 cols on mobile, 4 on sm, full row on lg */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {periods.map((p) => {
          const isActive = activePeriod?.period_number === p.period_number;
          const isCompleted = !isActive && !p.effectively_open && p.close_date && new Date(p.close_date) < new Date();
          const isInProgress = isActive || (p.effectively_open && !isCompleted);
          const isDisabled = !isInProgress && !isCompleted;

          const pct = p.capture.total > 0
            ? Math.round((p.capture.entered / p.capture.total) * 100)
            : 0;
          const hasData = p.capture.entered > 0;

          // Color for progress bar
          const barColor = pct >= 90 ? "bg-green-500" : pct >= 50 ? "bg-amber-500" : pct > 0 ? "bg-red-400" : "bg-slate-200";
          const pctColor = pct >= 90 ? "text-green-700" : pct >= 50 ? "text-amber-700" : pct > 0 ? "text-red-600" : "text-slate-400";

          const inner = (
            <div
              className={`rounded-xl p-3 border transition-all h-full ${
                isCompleted
                  ? "bg-green-50 border-green-300 ring-1 ring-green-200"
                  : isInProgress
                  ? "bg-orange-50 border-orange-300 ring-2 ring-orange-200 shadow-sm"
                  : "bg-slate-50 border-slate-200 border-dashed"
              } ${(hasData || isInProgress || isCompleted) ? "hover:shadow-md hover:scale-[1.02] cursor-pointer" : ""}`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className={`text-xs font-bold ${
                  isCompleted ? "text-green-700" : isInProgress ? "text-orange-700" : "text-slate-400"
                }`}>
                  {p.name}
                </span>
                {isCompleted && (
                  <svg className="w-3.5 h-3.5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                )}
                {isInProgress && (
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" />
                  </span>
                )}
                {isDisabled && !hasData && (
                  <svg className="w-3.5 h-3.5 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
              </div>

              {/* Status label */}
              {isInProgress && (
                <span className="text-[9px] text-orange-600 font-medium">En captura</span>
              )}
              {isCompleted && !hasData && (
                <span className="text-[9px] text-green-600 font-medium">Completado</span>
              )}

              {/* Capture progress bar + percentage */}
              {(hasData || isInProgress) && (
                <div className="mt-1.5">
                  <div className="flex items-center justify-between mb-0.5">
                    <span className={`text-[10px] font-bold tabular-nums ${pctColor}`}>
                      {pct}%
                    </span>
                    {pct >= 100 && (
                      <svg className="w-3 h-3 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                      </svg>
                    )}
                  </div>
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                  <p className="text-[9px] text-slate-400 mt-0.5 tabular-nums">
                    {p.capture.entered.toLocaleString()}/{p.capture.total.toLocaleString()}
                  </p>
                </div>
              )}

              {/* Dates */}
              {!hasData && !isInProgress && (
                <div className="text-[10px] text-slate-400 space-y-0.5 mt-1">
                  {p.open_date && <p>{formatDate(p.open_date)}</p>}
                  {p.close_date && <p className="text-slate-500">{formatDate(p.close_date)}</p>}
                  {!p.open_date && !p.close_date && <p className="italic">Sin fechas</p>}
                </div>
              )}
            </div>
          );

          // Wrap in Link if the period has data or is active/completed
          if (hasData || isInProgress || isCompleted) {
            return (
              <Link
                key={p.period_number}
                href={`/avance?t=${p.id}`}
                className="block no-underline"
              >
                {inner}
              </Link>
            );
          }

          return <div key={p.period_number}>{inner}</div>;
        })}
      </div>
    </div>
  );
}
