"use client";

import { formatStudentName } from "@/lib/format-name";
import React, { useState, useMemo, useCallback } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

/* ── Types ── */
type Group = { id: string; grade: number; letter: string };
type Subject = { id: string; name: string; short_name: string; counts_for_avg: boolean; sort_order: number; grade: number };
type Student = { id: string; full_name: string; list_num: number; group_id: string; isCambioInterno?: boolean; grupoOrigen?: string };
type GradeEntry = { score: number | null; absences: number; comment?: string };
type GradeMap = Record<string, Record<string, Record<number, GradeEntry>>>;

type Props = {
  groups: Group[];
  allSubjects: Subject[];
  allStudents: Student[];
  gradeMap: GradeMap;
};

/* ── Constants ── */
const PERIODS = [
  { id: 1, short: "SEPT", name: "Septiembre" },
  { id: 2, short: "OCT", name: "Octubre" },
  { id: 3, short: "NOV-DIC", name: "Nov-Dic" },
  { id: 4, short: "ENE-FEB", name: "Ene-Feb" },
  { id: 5, short: "MARZO", name: "Marzo" },
  { id: 6, short: "ABRIL", name: "Abril" },
  { id: 7, short: "MAYO", name: "Mayo" },
  { id: 8, short: "JUNIO", name: "Junio" },
];

const TRIMESTERS = [
  { id: 1, name: "1er Trimestre", periods: [1, 2] },
  { id: 2, name: "2do Trimestre", periods: [3, 4] },
  { id: 3, name: "3er Trimestre", periods: [5, 6, 7, 8] },
];

type FilterMode = "month" | "trimester" | "general";

// Subjects where score = count of infractions (not a grade)
const PENALTY_SUBJECTS = new Set(["TAR", "INAS", "INC"]);

function semaforoClass(score: number | null): string {
  if (score === null) return "";
  if (score < 7) return "bg-red-100 text-red-800";
  if (score < 8) return "bg-yellow-100 text-yellow-800";
  return "bg-green-100 text-green-800";
}

function penaltyClass(score: number | null): string {
  if (score === null || score === 0) return "";
  if (score <= 2) return "bg-amber-100 text-amber-800";
  return "bg-red-100 text-red-800";
}

function fmt(n: number | null): string {
  return n !== null ? Math.round(n).toString() : "—";
}

export default function ConcentradoFiltered({ groups, allSubjects, allStudents, gradeMap }: Props) {
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("all");
  const [filterMode, setFilterMode] = useState<FilterMode>("month");
  const [selectedPeriod, setSelectedPeriod] = useState<number>(1);
  const [selectedTrimester, setSelectedTrimester] = useState<number>(1);

  // Derived data
  const selectedGroup = groups.find((g) => g.id === selectedGroupId);
  const subjectsForGroup = useMemo(
    () => selectedGroup ? allSubjects.filter((s) => s.grade === selectedGroup.grade).sort((a, b) => a.sort_order - b.sort_order) : [],
    [selectedGroup, allSubjects]
  );
  const studentsForGroup = useMemo(
    () => allStudents.filter((s) => s.group_id === selectedGroupId).sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "")),
    [selectedGroupId, allStudents]
  );

  // For averages/totals, exclude cambio interno students (they only count in their origin group)
  const studentsForCalc = useMemo(
    () => studentsForGroup.filter((s) => !s.isCambioInterno),
    [studentsForGroup]
  );

  const displaySubjects = selectedSubjectId === "all"
    ? subjectsForGroup
    : subjectsForGroup.filter((s) => s.id === selectedSubjectId);

  // Which periods to show
  const visiblePeriods: number[] = useMemo(() => {
    if (filterMode === "month") return [selectedPeriod];
    if (filterMode === "trimester") {
      const t = TRIMESTERS.find((t) => t.id === selectedTrimester);
      return t ? t.periods : [];
    }
    return [1, 2, 3, 4, 5, 6, 7, 8];
  }, [filterMode, selectedPeriod, selectedTrimester]);

  const activeTrimester = filterMode === "trimester" ? TRIMESTERS.find((t) => t.id === selectedTrimester) : null;

  // Helper functions
  function getScore(studentId: string, subjectId: string, period: number): number | null {
    return gradeMap[studentId]?.[subjectId]?.[period]?.score ?? null;
  }
  function getComment(studentId: string, subjectId: string, period: number): string | undefined {
    return gradeMap[studentId]?.[subjectId]?.[period]?.comment;
  }
  function getTrimesterAvg(studentId: string, subjectId: string, periods: number[]): number | null {
    const scores = periods.map((p) => getScore(studentId, subjectId, p)).filter((s): s is number => s !== null);
    if (scores.length === 0) return null;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  }
  function getSubjectFinal(studentId: string, subjectId: string): number | null {
    const avgs = TRIMESTERS.map((t) => getTrimesterAvg(studentId, subjectId, t.periods)).filter((a): a is number => a !== null);
    if (avgs.length === 0) return null;
    return avgs.reduce((a, b) => a + b, 0) / avgs.length;
  }

  // Compute penalty totals for a subject across all students in the group
  function penaltyTotal(subjectId: string, period: number): number {
    return studentsForCalc.reduce((sum, st) => {
      const s = getScore(st.id, subjectId, period);
      return sum + (s ?? 0);
    }, 0);
  }
  function penaltyTotalTrimester(subjectId: string, periods: number[]): number {
    return periods.reduce((sum, p) => sum + penaltyTotal(subjectId, p), 0);
  }
  function penaltyTotalGeneral(subjectId: string): number {
    return [1,2,3,4,5,6,7,8].reduce((sum, p) => sum + penaltyTotal(subjectId, p), 0);
  }

  // Title for print header
  const filterTitle = filterMode === "month"
    ? PERIODS.find((p) => p.id === selectedPeriod)?.name ?? ""
    : filterMode === "trimester"
    ? TRIMESTERS.find((t) => t.id === selectedTrimester)?.name ?? ""
    : "General";

  const subjectTitle = selectedSubjectId === "all"
    ? "Todas las materias"
    : displaySubjects[0]?.name ?? "";

  /* ── PDF generation (client-side) ── */
  const handleDownloadPDF = useCallback(() => {
    if (!selectedGroup || displaySubjects.length === 0) return;

    const groupLabel = `${selectedGroup.grade}° "${selectedGroup.letter}"`;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "letter" });
    const pageW = doc.internal.pageSize.getWidth();

    // Header
    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    doc.text(`Concentrado — ${groupLabel} — ${filterTitle}`, pageW / 2, 12, { align: "center" });
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(`Instituto Don Vasco — Secundaria  •  Ciclo 2026-2027  •  ${new Date().toLocaleDateString("es-MX", { dateStyle: "long" })}`, pageW / 2, 17, { align: "center" });

    // Build table data based on filterMode
    let head: string[][] = [];
    let body: (string | number)[][] = [];
    const styles: Record<number, Record<number, { fillColor?: [number, number, number] }>> = {};

    function semaforo(score: number | null): [number, number, number] | undefined {
      if (score === null) return undefined;
      if (score < 7) return [254, 226, 226];   // red-100
      if (score < 8) return [254, 243, 199];   // yellow-100
      return [209, 250, 229];                   // green-100
    }

    if (filterMode === "month") {
      head = [["N°", "Alumno", ...displaySubjects.flatMap(s => [s.short_name, "IA"])]];
      body = studentsForGroup.map((st, idx) => {
        const row: (string | number)[] = [st.isCambioInterno ? "CI" : st.list_num, formatStudentName(st.full_name) + (st.isCambioInterno ? " (CI)" : "")];
        displaySubjects.forEach(s => {
          const score = getScore(st.id, s.id, selectedPeriod);
          const abs = gradeMap[st.id]?.[s.id]?.[selectedPeriod]?.absences ?? 0;
          row.push(score !== null ? Math.round(score) : "—");
          row.push(abs || "");
          const fill = semaforo(score);
          if (fill) {
            if (!styles[idx]) styles[idx] = {};
            styles[idx][row.length - 2] = { fillColor: fill };
          }
        });
        return row;
      });
    } else if (filterMode === "trimester" && activeTrimester) {
      const subHead = ["N°", "Alumno"];
      displaySubjects.forEach(s => {
        activeTrimester.periods.forEach(p => { subHead.push(PERIODS.find(pp => pp.id === p)?.short ?? `P${p}`); subHead.push("IA"); });
        subHead.push("Prom."); subHead.push("IA");
      });
      subHead.push("Prom. Trim.");
      head = [subHead];

      body = studentsForGroup.map((st, idx) => {
        const row: (string | number)[] = [st.isCambioInterno ? "CI" : st.list_num, formatStudentName(st.full_name) + (st.isCambioInterno ? " (CI)" : "")];
        displaySubjects.forEach(s => {
          activeTrimester.periods.forEach(p => {
            const score = getScore(st.id, s.id, p);
            const abs = gradeMap[st.id]?.[s.id]?.[p]?.absences ?? 0;
            row.push(score !== null ? Math.round(score) : "—");
            row.push(abs || "");
            const fill = semaforo(score);
            if (fill) { if (!styles[idx]) styles[idx] = {}; styles[idx][row.length - 2] = { fillColor: fill }; }
          });
          const avg = getTrimesterAvg(st.id, s.id, activeTrimester.periods);
          const totalAbs = activeTrimester.periods.reduce((sum, p) => sum + (gradeMap[st.id]?.[s.id]?.[p]?.absences ?? 0), 0);
          row.push(avg !== null ? Math.round(avg) : "—");
          row.push(totalAbs || "");
          const fill = semaforo(avg);
          if (fill) { if (!styles[idx]) styles[idx] = {}; styles[idx][row.length - 2] = { fillColor: fill }; }
        });
        // Prom. Trimestral general
        const avgs = allSubjects.filter(s => s.grade === selectedGroup.grade && s.counts_for_avg)
          .map(s => getTrimesterAvg(st.id, s.id, activeTrimester.periods)).filter((a): a is number => a !== null);
        const genAvg = avgs.length > 0 ? avgs.reduce((a, b) => a + b, 0) / avgs.length : null;
        row.push(genAvg !== null ? (Math.round(genAvg * 10) / 10).toString() : "—");
        const fill = semaforo(genAvg);
        if (fill) { if (!styles[idx]) styles[idx] = {}; styles[idx][row.length - 1] = { fillColor: fill }; }
        return row;
      });
    } else {
      // General
      head = [["N°", "Alumno", ...displaySubjects.flatMap(s => [s.short_name, "IA"]), "Prom. Gral."]];
      body = studentsForGroup.map((st, idx) => {
        const row: (string | number)[] = [st.isCambioInterno ? "CI" : st.list_num, formatStudentName(st.full_name) + (st.isCambioInterno ? " (CI)" : "")];
        displaySubjects.forEach(s => {
          const final = getSubjectFinal(st.id, s.id);
          const totalAbs = [1,2,3,4,5,6,7,8].reduce((sum, p) => sum + (gradeMap[st.id]?.[s.id]?.[p]?.absences ?? 0), 0);
          row.push(final !== null ? Math.round(final) : "—");
          row.push(totalAbs || "");
          const fill = semaforo(final);
          if (fill) { if (!styles[idx]) styles[idx] = {}; styles[idx][row.length - 2] = { fillColor: fill }; }
        });
        const avgs = allSubjects.filter(s => s.grade === selectedGroup.grade && s.counts_for_avg)
          .map(s => getSubjectFinal(st.id, s.id)).filter((a): a is number => a !== null);
        const genAvg = avgs.length > 0 ? avgs.reduce((a, b) => a + b, 0) / avgs.length : null;
        row.push(genAvg !== null ? (Math.round(genAvg * 10) / 10).toString() : "—");
        const fill = semaforo(genAvg);
        if (fill) { if (!styles[idx]) styles[idx] = {}; styles[idx][row.length - 1] = { fillColor: fill }; }
        return row;
      });
    }

    autoTable(doc, {
      startY: 20,
      head,
      body,
      theme: "grid",
      headStyles: { fillColor: [29, 78, 158], fontSize: 6, halign: "center", cellPadding: 1.5 },
      bodyStyles: { fontSize: 6, cellPadding: 1.2 },
      columnStyles: { 0: { halign: "center", cellWidth: 7 }, 1: { cellWidth: 35 } },
      styles: { overflow: "linebreak", lineWidth: 0.15, lineColor: [200, 200, 200] },
      didParseCell: (data: any) => {
        if (data.section === "body") {
          const colIdx = data.column.index;
          const rowIdx = data.row.index;
          if (colIdx > 1) data.cell.styles.halign = "center";
          if (styles[rowIdx]?.[colIdx]) {
            data.cell.styles.fillColor = styles[rowIdx][colIdx].fillColor;
          }
        }
      },
      margin: { left: 5, right: 5 },
    });

    const modeLabel = filterMode === "month" ? PERIODS.find(p => p.id === selectedPeriod)?.short ?? "P"
      : filterMode === "trimester" ? `T${selectedTrimester}` : "General";
    doc.save(`Concentrado_${selectedGroup.grade}${selectedGroup.letter}_${modeLabel}_${new Date().toISOString().slice(0, 10)}.pdf`);
  }, [selectedGroup, displaySubjects, studentsForGroup, filterMode, selectedPeriod, selectedTrimester, activeTrimester, gradeMap, allSubjects, filterTitle, getScore, getTrimesterAvg, getSubjectFinal]);

  return (
    <div>
      {/* Print styles */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page { size: landscape; margin: 6mm 4mm; }
          body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .card { box-shadow: none !important; border: 1px solid #d1d5db !important; }
          .concentrado-f-print-header { display: flex !important; }
          .print-hidden { display: none !important; }
          .grade-table { font-size: 13px !important; }
          .grade-table th, .grade-table td { padding: 4px 6px !important; }
          .grade-table th { font-weight: 700 !important; font-size: 13px !important; }
          .grade-table thead th { border-bottom: 2px solid #4338ca !important; }
          .grade-table tfoot td { font-size: 14px !important; padding: 6px !important; }
        }
      `}} />

      {/* Filters */}
      <div className="card p-4 mb-4 print-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Group selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Grupo</label>
            <select
              value={selectedGroupId}
              onChange={(e) => {
                setSelectedGroupId(e.target.value);
                setSelectedSubjectId("all");
              }}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            >
              <option value="">— Seleccionar grupo —</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.grade}° &ldquo;{g.letter}&rdquo;</option>
              ))}
            </select>
          </div>

          {/* Subject selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Materia</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              disabled={!selectedGroupId}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:opacity-50"
            >
              <option value="all">Todas las materias</option>
              {subjectsForGroup.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {/* Filter mode */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Vista</label>
            <div className="flex gap-1">
              {([
                { key: "month" as FilterMode, label: "Mes" },
                { key: "trimester" as FilterMode, label: "Trimestre" },
                { key: "general" as FilterMode, label: "General" },
              ]).map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setFilterMode(opt.key)}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    filterMode === opt.key
                      ? "bg-primary-600 text-white shadow-sm"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Period/Trimester sub-selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
              {filterMode === "month" ? "Periodo" : filterMode === "trimester" ? "Trimestre" : "—"}
            </label>
            {filterMode === "month" && (
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(Number(e.target.value))}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              >
                {PERIODS.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
            {filterMode === "trimester" && (
              <select
                value={selectedTrimester}
                onChange={(e) => setSelectedTrimester(Number(e.target.value))}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              >
                {TRIMESTERS.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            )}
            {filterMode === "general" && (
              <div className="px-3 py-2 text-sm text-slate-400 italic">Todos los periodos</div>
            )}
          </div>
        </div>
      </div>

      {/* No group selected */}
      {!selectedGroupId && (
        <div className="empty-state py-16 text-center">
          <svg className="w-12 h-12 mx-auto text-slate-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
          </svg>
          <p className="text-slate-500 font-medium">Selecciona un grupo para ver el concentrado</p>
        </div>
      )}

      {/* Table */}
      {selectedGroupId && studentsForGroup.length > 0 && (
        <>
          {/* Action buttons */}
          <div className="flex justify-end gap-2 mb-3 print-hidden">
            <button
              onClick={() => {
                const params = new URLSearchParams({
                  groupId: selectedGroupId,
                  filterMode,
                  period: selectedPeriod.toString(),
                  trimester: selectedTrimester.toString(),
                  subjectId: selectedSubjectId,
                });
                const link = document.createElement("a");
                link.href = `/api/concentrados/excel?${params.toString()}`;
                link.download = "";
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
              }}
              className="btn-secondary text-sm flex items-center gap-2 !border-green-200 !text-green-700 hover:!bg-green-50 hover:!border-green-300"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Descargar Excel
            </button>
            <button
              onClick={handleDownloadPDF}
              className="btn-secondary text-sm flex items-center gap-2 !border-red-200 !text-red-700 hover:!bg-red-50 hover:!border-red-300"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              Descargar PDF
            </button>
            <button
              onClick={() => window.print()}
              className="btn-primary text-sm flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              Imprimir
            </button>
          </div>

          {/* Print header */}
          <div className="hidden concentrado-f-print-header items-center justify-between mb-3 pb-2 border-b-2 border-primary-600">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-idv.png" alt="IDV" className="w-14 h-14 object-contain" />
              <div>
                <h1 className="text-base font-bold text-slate-900">Instituto Don Vasco — Secundaria</h1>
                <p className="text-sm text-slate-500">Concentrado de Calificaciones — Ciclo Escolar 2026-2027</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-base font-bold text-slate-900">
                {selectedGroup?.grade}° &ldquo;{selectedGroup?.letter}&rdquo;
              </p>
              <p className="text-sm text-slate-500">
                {filterTitle} — {subjectTitle}
              </p>
            </div>
          </div>

          {/* Semáforo */}
          <div className="flex flex-wrap gap-4 mb-3 text-xs">
            <span className="px-2 py-1 rounded bg-red-100 text-red-800">5-6.9</span>
            <span className="px-2 py-1 rounded bg-yellow-100 text-yellow-800">7-7.9</span>
            <span className="px-2 py-1 rounded bg-green-100 text-green-800">8-10</span>
            <span className="text-slate-300">|</span>
            <span className="px-2 py-1 rounded bg-red-100 text-red-800">≥3 incump.</span>
            <span className="px-2 py-1 rounded bg-amber-100 text-amber-800">1-2 incump.</span>
          </div>

          <div className="card overflow-x-auto">
            {/* ── Month view: single period, all subjects ── */}
            {filterMode === "month" && (
              <table className="grade-table">
                <thead>
                  <tr>
                    <th className="w-10">N°</th>
                    <th className="min-w-[180px]">Nombre</th>
                    {displaySubjects.map((s) => (
                      <th key={s.id} className={`text-center text-xs border-l border-slate-200 ${!s.counts_for_avg ? "bg-slate-50 text-slate-400 italic" : ""}`}>
                        {s.short_name}
                        {!s.counts_for_avg && <span className="block text-[10px] font-normal not-italic text-slate-400">N/C</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {studentsForGroup.map((student) => (
                    <tr key={student.isCambioInterno ? student.id + "-ci" : student.id} className={student.isCambioInterno ? "bg-amber-50/50" : ""}>
                      <td className="text-center text-slate-500 tabular-nums text-xs">{student.isCambioInterno ? "CI" : student.list_num}</td>
                      <td className="text-xs font-medium text-slate-900">{formatStudentName(student.full_name)}{student.isCambioInterno && <span className="ml-1 text-[10px] text-amber-600 font-semibold">(CI)</span>}</td>
                      {displaySubjects.map((s) => {
                        const score = getScore(student.id, s.id, selectedPeriod);
                        const comment = getComment(student.id, s.id, selectedPeriod);
                        return (
                          <td key={s.id} className={`text-center text-xs tabular-nums border-l border-slate-100 ${PENALTY_SUBJECTS.has(s.short_name) ? penaltyClass(score) : semaforoClass(score)} ${comment ? "relative group/c cursor-help" : ""}`}>
                            {fmt(score)}
                            {comment && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-blue-500 rounded-full print:hidden" />}
                            {comment && (
                              <div className="absolute z-50 hidden group-hover/c:block bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 text-[11px] text-left font-normal text-white bg-slate-800 rounded shadow-lg whitespace-pre-wrap max-w-[200px] print:hidden">
                                {comment}
                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800" />
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                {/* Penalty totals row */}
                <tfoot>
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                    <td className="text-center text-xs text-slate-500">Σ</td>
                    <td className="text-xs font-semibold text-slate-700">Total grupo</td>
                    {displaySubjects.map((s) => {
                      if (!PENALTY_SUBJECTS.has(s.short_name)) return <td key={s.id} className="border-l border-slate-100" />;
                      const total = penaltyTotal(s.id, selectedPeriod);
                      return <td key={s.id} className="text-center text-xs tabular-nums font-bold border-l border-slate-100 text-red-700">{total}</td>;
                    })}
                  </tr>
                </tfoot>
              </table>
            )}

            {/* ── Trimester view: periods + average for trimester ── */}
            {filterMode === "trimester" && activeTrimester && (
              <table className="grade-table">
                <thead>
                  <tr>
                    <th rowSpan={2} className="w-10">N°</th>
                    <th rowSpan={2} className="min-w-[180px]">Nombre</th>
                    {displaySubjects.map((s) => (
                      <th
                        key={s.id}
                        colSpan={activeTrimester.periods.length + 1}
                        className={`text-center text-xs border-l border-slate-200 ${!s.counts_for_avg ? "bg-slate-50 text-slate-400 italic" : ""}`}
                      >
                        {s.short_name}
                        {!s.counts_for_avg && <span className="ml-1 text-[10px] font-normal not-italic text-slate-400">(N/C)</span>}
                      </th>
                    ))}
                    <th rowSpan={2} className="w-16 text-center border-l border-slate-300 bg-slate-100">Prom. Trim.</th>
                  </tr>
                  <tr>
                    {displaySubjects.map((s) => (
                      <React.Fragment key={s.id}>
                        {activeTrimester.periods.map((p) => (
                          <th key={p} className="text-center text-xs w-12 border-l border-slate-200">{PERIODS.find((pp) => pp.id === p)?.short ?? ""}</th>
                        ))}
                        <th className="text-center text-xs w-12 border-l border-slate-200 bg-primary-50/50 font-bold">Prom.</th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {studentsForGroup.map((student) => {
                    // Trimester general avg across curricular subjects
                    const curAvgs = allSubjects
                      .filter((s) => s.grade === selectedGroup!.grade && s.counts_for_avg)
                      .map((s) => getTrimesterAvg(student.id, s.id, activeTrimester.periods))
                      .filter((a): a is number => a !== null);
                    const trimGenAvg = curAvgs.length > 0 ? curAvgs.reduce((a, b) => a + b, 0) / curAvgs.length : null;
                    return (
                      <tr key={student.isCambioInterno ? student.id + "-ci" : student.id} className={student.isCambioInterno ? "bg-amber-50/50" : ""}>
                        <td className="text-center text-slate-500 tabular-nums text-xs">{student.isCambioInterno ? "CI" : student.list_num}</td>
                        <td className="text-xs font-medium text-slate-900">{formatStudentName(student.full_name)}{student.isCambioInterno && <span className="ml-1 text-[10px] text-amber-600 font-semibold">(CI)</span>}</td>
                        {displaySubjects.map((s) => {
                          const trimAvg = getTrimesterAvg(student.id, s.id, activeTrimester.periods);
                          return (
                            <React.Fragment key={s.id}>
                              {activeTrimester.periods.map((p) => {
                                const score = getScore(student.id, s.id, p);
                                const comment = getComment(student.id, s.id, p);
                                return (
                                  <td key={p} className={`text-center text-xs tabular-nums border-l border-slate-100 ${semaforoClass(score)} ${comment ? "relative group/c cursor-help" : ""}`}>
                                    {fmt(score)}
                                    {comment && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-blue-500 rounded-full print:hidden" />}
                                    {comment && (
                                      <div className="absolute z-50 hidden group-hover/c:block bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 text-[11px] text-left font-normal text-white bg-slate-800 rounded shadow-lg whitespace-pre-wrap max-w-[200px] print:hidden">
                                        {comment}
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800" />
                                      </div>
                                    )}
                                  </td>
                                );
                              })}
                              <td className={`text-center text-xs tabular-nums border-l border-slate-100 font-semibold ${PENALTY_SUBJECTS.has(s.short_name) ? penaltyClass(trimAvg) : semaforoClass(trimAvg)}`}>{fmt(trimAvg)}</td>
                            </React.Fragment>
                          );
                        })}
                        <td className={`text-center text-xs font-bold tabular-nums border-l border-slate-200 ${semaforoClass(trimGenAvg)}`}>{fmt(trimGenAvg)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                {/* Penalty totals row */}
                <tfoot>
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                    <td className="text-center text-xs text-slate-500">Σ</td>
                    <td className="text-xs font-semibold text-slate-700">Total grupo</td>
                    {displaySubjects.map((s) => {
                      if (!PENALTY_SUBJECTS.has(s.short_name)) {
                        return (
                          <React.Fragment key={s.id}>
                            {activeTrimester!.periods.map((p) => <td key={p} className="border-l border-slate-100" />)}
                            <td className="border-l border-slate-100" />
                          </React.Fragment>
                        );
                      }
                      return (
                        <React.Fragment key={s.id}>
                          {activeTrimester!.periods.map((p) => (
                            <td key={p} className="text-center text-xs tabular-nums font-bold border-l border-slate-100 text-red-700">{penaltyTotal(s.id, p)}</td>
                          ))}
                          <td className="text-center text-xs tabular-nums font-bold border-l border-slate-100 text-red-700 bg-red-50">
                            {penaltyTotalTrimester(s.id, activeTrimester!.periods)}
                          </td>
                        </React.Fragment>
                      );
                    })}
                    <td className="border-l border-slate-200" />
                  </tr>
                </tfoot>
              </table>
            )}

            {/* ── General view: all subjects with final average ── */}
            {filterMode === "general" && (
              <table className="grade-table">
                <thead>
                  <tr>
                    <th className="w-10">N°</th>
                    <th className="min-w-[180px]">Nombre</th>
                    {displaySubjects.map((s) => (
                      <th key={s.id} className={`text-center text-xs border-l border-slate-200 ${!s.counts_for_avg ? "bg-slate-50 text-slate-400 italic" : ""}`}>
                        {s.short_name}
                        {!s.counts_for_avg && <span className="block text-[10px] font-normal not-italic text-slate-400">N/C</span>}
                      </th>
                    ))}
                    <th className="w-16 text-center border-l border-slate-300 bg-slate-100">Prom. Gral.</th>
                  </tr>
                </thead>
                <tbody>
                  {studentsForGroup.map((student) => {
                    const curAvgs = allSubjects
                      .filter((s) => s.grade === selectedGroup!.grade && s.counts_for_avg)
                      .map((s) => getSubjectFinal(student.id, s.id))
                      .filter((a): a is number => a !== null);
                    const genAvg = curAvgs.length > 0 ? curAvgs.reduce((a, b) => a + b, 0) / curAvgs.length : null;
                    return (
                      <tr key={student.isCambioInterno ? student.id + "-ci" : student.id} className={student.isCambioInterno ? "bg-amber-50/50" : ""}>
                        <td className="text-center text-slate-500 tabular-nums text-xs">{student.isCambioInterno ? "CI" : student.list_num}</td>
                        <td className="text-xs font-medium text-slate-900">{formatStudentName(student.full_name)}{student.isCambioInterno && <span className="ml-1 text-[10px] text-amber-600 font-semibold">(CI)</span>}</td>
                        {displaySubjects.map((s) => {
                          const final = getSubjectFinal(student.id, s.id);
                          return (
                            <td key={s.id} className={`text-center text-xs tabular-nums border-l border-slate-100 ${PENALTY_SUBJECTS.has(s.short_name) ? penaltyClass(final) : semaforoClass(final)}`}>{fmt(final)}</td>
                          );
                        })}
                        <td className={`text-center text-xs font-bold tabular-nums border-l border-slate-200 ${semaforoClass(genAvg)}`}>{fmt(genAvg)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                {/* Penalty totals row */}
                <tfoot>
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                    <td className="text-center text-xs text-slate-500">Σ</td>
                    <td className="text-xs font-semibold text-slate-700">Total grupo</td>
                    {displaySubjects.map((s) => {
                      if (!PENALTY_SUBJECTS.has(s.short_name)) return <td key={s.id} className="border-l border-slate-100" />;
                      const total = penaltyTotalGeneral(s.id);
                      return <td key={s.id} className="text-center text-xs tabular-nums font-bold border-l border-slate-100 text-red-700">{total}</td>;
                    })}
                    <td className="border-l border-slate-200" />
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          {/* Print footer — signature */}
          <div className="hidden concentrado-f-print-header mt-8 px-4">
            <div className="flex justify-end">
              <div className="text-center">
                <div className="w-56 border-t border-slate-400 pt-1">
                  <p className="text-xs font-semibold text-slate-800">Lic. Ana Laura Zúñiga García</p>
                  <p className="text-[10px] text-slate-500">Directora de Secundaria</p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
