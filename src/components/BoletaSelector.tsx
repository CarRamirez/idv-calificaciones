"use client";

import { formatStudentName } from "@/lib/format-name";
import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BoletaView from "./BoletaView";

type Group = { id: string; grade: number; letter: string };
type Student = { id: string; full_name: string; list_num: number };

type BoletaData = {
  student: { id: string; full_name: string; list_num: number };
  group: { grade: number; letter: string };
  subjects: {
    id: string;
    name: string;
    short_name: string;
    counts_for_avg: boolean;
    sort_order: number;
  }[];
  gradeMap: Record<string, Record<number, { score: number | null; absences: number }>>;
};

const GRADO_COLOR: Record<number, { texto: string; fondo: string; borde: string; barra: string }> = {
  1: { texto: "text-blue-700 dark:text-blue-300", fondo: "bg-blue-50 dark:bg-blue-500/10", borde: "border-blue-200 dark:border-blue-500/30", barra: "bg-blue-500" },
  2: { texto: "text-emerald-700 dark:text-emerald-300", fondo: "bg-emerald-50 dark:bg-emerald-500/10", borde: "border-emerald-200 dark:border-emerald-500/30", barra: "bg-emerald-500" },
  3: { texto: "text-purple-700 dark:text-purple-300", fondo: "bg-purple-50 dark:bg-purple-500/10", borde: "border-purple-200 dark:border-purple-500/30", barra: "bg-purple-500" },
};

export default function BoletaSelector({ groups }: { groups: Group[] }) {
  const supabase = createClient();
  const router = useRouter();
  const [grado, setGrado] = useState<number>(0);
  const [grupo, setGrupo] = useState<string | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);

  // Preview state
  const [selectedStudent, setSelectedStudent] = useState<string>("");
  const [boletaData, setBoletaData] = useState<BoletaData | null>(null);
  const [loadingBoleta, setLoadingBoleta] = useState(false);

  const grados = Array.from(new Set(groups.map(g => g.grade))).sort();
  const sortedGroups = [...groups].sort((a, b) => a.grade - b.grade || a.letter.localeCompare(b.letter));
  const visibles = sortedGroups.filter(g => !grado || g.grade === grado);
  const selectedGroup = groups.find(g => g.id === grupo);

  useEffect(() => {
    if (!grupo) { setStudents([]); setSelectedStudent(""); setBoletaData(null); return; }
    setLoading(true);
    setSelectedStudent("");
    setBoletaData(null);
    supabase
      .from("students")
      .select("id, full_name, list_num")
      .eq("group_id", grupo)
      .eq("status", "activo")
      .order("full_name")
      .then(({ data }) => {
        setStudents(data || []);
        setLoading(false);
      });
  }, [grupo, supabase]);

  const fetchBoleta = useCallback(async (studentId: string) => {
    if (!studentId) { setBoletaData(null); return; }
    setLoadingBoleta(true);
    try {
      const res = await fetch(`/api/boleta?studentId=${studentId}`);
      if (res.ok) {
        const data = await res.json();
        setBoletaData(data);
      }
    } catch (err) {
      console.error("Error fetching boleta:", err);
    } finally {
      setLoadingBoleta(false);
    }
  }, []);

  useEffect(() => {
    if (selectedStudent) {
      fetchBoleta(selectedStudent);
    } else {
      setBoletaData(null);
    }
  }, [selectedStudent, fetchBoleta]);

  const seg = (activo: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-semibold transition ${activo ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"}`;

  return (
    <div className="space-y-5">
      {/* ── Filter bar ── */}
      <div className="card flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Grado</span>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button className={seg(!grado)} onClick={() => { setGrado(0); setGrupo(null); }}>Todos</button>
            {grados.map(gr => (
              <button key={gr} className={seg(grado === gr)} onClick={() => { setGrado(gr); setGrupo(null); }}>{gr}°</button>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-xs font-bold uppercase tracking-wider text-slate-400">Grupo</span>
          {visibles.map(g => {
            const c = GRADO_COLOR[g.grade];
            const activo = g.id === grupo;
            return (
              <button key={g.id} onClick={async () => {
                setGrado(g.grade);
                setGrupo(g.id);
                // Navigate to first student boleta
                const { data: firstStudent } = await supabase
                  .from("students")
                  .select("id")
                  .eq("group_id", g.id)
                  .eq("status", "activo")
                  .order("full_name")
                  .limit(1)
                  .single();
                if (firstStudent) {
                  router.push("/boleta/" + firstStudent.id);
                }
              }}
                className={`inline-flex min-w-[3.25rem] items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums transition ${activo
                  ? `${c.barra} text-white shadow-sm`
                  : `${c.fondo} ${c.texto} hover:brightness-95`}`}>
                {g.grade}°{g.letter}
              </button>
            );
          })}
          {!visibles.length && <span className="text-sm text-slate-400">Sin grupos.</span>}
        </div>
      </div>

      {/* ── No group selected ── */}
      {!grupo && (
        <div className="card border-dashed p-10 text-center text-slate-400">
          Elige un grupo para ver sus boletas.
        </div>
      )}

      {/* ── Group selected: show students ── */}
      {grupo && selectedGroup && (
        <div className="space-y-4">
          {/* Group header + dropdown */}
          {(() => {
            const c = GRADO_COLOR[selectedGroup.grade];
            return (
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-4 ${c.fondo} ${c.borde}`}>
                <div className="flex items-center gap-4">
                  <span className={`text-4xl font-black ${c.texto}`}>{selectedGroup.grade}°{selectedGroup.letter}</span>
                  <span>
                    <span className="block font-semibold">Boletas del grupo</span>
                    <span className="block text-sm text-slate-500">{loading ? "Cargando..." : `${students.length} alumnos`}</span>
                  </span>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  {/* Student dropdown for preview */}
                  {!loading && students.length > 0 && (
                    <div className="flex items-center gap-2">
                      <label htmlFor="preview-student" className="text-xs font-medium text-slate-500 whitespace-nowrap">
                        Vista previa:
                      </label>
                      <select
                        id="preview-student"
                        value={selectedStudent}
                        onChange={(e) => setSelectedStudent(e.target.value)}
                        className="input-field text-sm py-1.5 pr-8 max-w-[14rem] sm:max-w-xs"
                      >
                        <option value="">— Seleccionar alumno —</option>
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.list_num}. {formatStudentName(s.full_name)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {students.length > 0 && (
                    <Link href={`/boleta/grupo/${grupo}`}
                      className="btn-primary rounded-xl text-sm px-4 py-2.5 inline-flex items-center gap-2">
                      🖨️ Grupo completo ({students.length})
                    </Link>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ── Inline boleta preview ── */}
          {loadingBoleta && (
            <div className="card p-8 text-center text-slate-400">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
              <p className="mt-2 text-sm">Cargando boleta...</p>
            </div>
          )}

          {boletaData && !loadingBoleta && (
            <div className="card rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {formatStudentName(boletaData.student.full_name)}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {boletaData.group.grade}°{boletaData.group.letter} · N° Lista: {boletaData.student.list_num}
                  </p>
                </div>
                <Link
                  href={`/boleta/${boletaData.student.id}`}
                  className="btn-secondary text-xs px-3 py-1.5 inline-flex items-center gap-1"
                >
                  Abrir boleta completa
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                </Link>
              </div>
              <BoletaView
                student={boletaData.student}
                group={boletaData.group}
                subjects={boletaData.subjects}
                gradeMap={boletaData.gradeMap}
              />
            </div>
          )}

          {/* Student list */}
          {!selectedStudent && !loadingBoleta && (
            <>
              {loading ? (
                <div className="card p-8 text-center text-slate-400">
                  <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
                  <p className="mt-2 text-sm">Cargando alumnos...</p>
                </div>
              ) : students.length === 0 ? (
                <div className="card border-dashed p-10 text-center text-slate-400">
                  No hay alumnos activos en este grupo.
                </div>
              ) : (
                <div className="card overflow-hidden rounded-2xl">
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {students.map((s, i) => (
                      <button key={s.id} onClick={() => setSelectedStudent(s.id)}
                        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors group text-left">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {i + 1}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-slate-800 dark:text-slate-200 group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors truncate">
                            {formatStudentName(s.full_name)}
                          </span>
                        </span>
                        <svg className="w-4 h-4 text-slate-300 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
