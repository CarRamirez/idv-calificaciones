export const dynamic = "force-dynamic";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getEffectiveProfile } from "@/lib/impersonation";
import Navbar from "@/components/Navbar";
import CapturaCliente from "./CapturaCliente";

export default async function CapturaPage() {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();
  if (!profile) redirect("/login");

  const { effectiveProfile } = await getEffectiveProfile(user.id, profile);

  /* ── School year ── */
  const { data: schoolYear } = await supabase
    .from("school_years")
    .select("id, name")
    .eq("is_current", true)
    .single();

  /* ── Open periods ── */
  const { data: periodosRaw } = await supabase
    .from("evaluation_periods")
    .select("id, period_number, name, is_open, open_date, close_date")
    .eq("school_year_id", schoolYear?.id ?? "")
    .order("period_number");

  const now = new Date();
  const periodoAbierto = (periodosRaw ?? []).find((p: any) => {
    if (!p.is_open) return false;
    if (p.open_date && now < new Date(p.open_date)) return false;
    if (p.close_date && now > new Date(p.close_date)) return false;
    return true;
  });

  /* ── Groups (exclude "Bajas") ── */
  const { data: groupsRaw } = await supabase
    .from("groups")
    .select("id, grade, letter")
    .neq("letter", "Bajas")
    .order("grade")
    .order("letter");

  const groups = (groupsRaw ?? []).map((g: any) => ({
    id: g.id,
    grade: g.grade,
    letter: g.letter,
  }));

  /* ── Subjects ── */
  const { data: subjectsRaw } = await supabase
    .from("subjects")
    .select("id, name, short_name, sort_order, counts_for_avg, grade")
    .order("sort_order");

  const subjects = (subjectsRaw ?? []).map((s: any) => ({
    id: s.id,
    name: s.name,
    short_name: s.short_name,
    sort_order: s.sort_order ?? 0,
    counts_for_avg: s.counts_for_avg !== false,
    grade: s.grade as number,
  }));

  /* ── Teacher assignments ── */
  const { data: assignmentsRaw } = await supabase
    .from("teacher_assignments")
    .select("teacher_id, group_id, subject_id, profiles!inner(full_name)");

  const teacherMap: Record<string, string[]> = {};
  (assignmentsRaw ?? []).forEach((a: any) => {
    const key = `${a.group_id}-${a.subject_id}`;
    const name = (a.profiles as any)?.full_name ?? "—";
    if (!teacherMap[key]) teacherMap[key] = [];
    if (!teacherMap[key].includes(name)) teacherMap[key].push(name);
  });

  /* ── Active students per group (count) ── */
  const { data: studentsRaw } = await supabase
    .from("students")
    .select("id, group_id")
    .eq("status", "activo");

  const studentCounts: Record<string, number> = {};
  (studentsRaw ?? []).forEach((s: any) => {
    studentCounts[s.group_id] = (studentCounts[s.group_id] ?? 0) + 1;
  });

  /* ── Avance: captured grades per group-subject for the open period ── */
  const avance: { group_id: string; subject_id: string; total_students: number; captured: number }[] = [];
  if (periodoAbierto) {
    const { data: gradesRaw } = await supabase
      .from("grades")
      .select("student_id, subject_id")
      .eq("period", periodoAbierto.period_number)
      .not("score", "is", null);

    // Build set of captured student-subject pairs
    const capturedSet = new Set<string>();
    (gradesRaw ?? []).forEach((g: any) => {
      capturedSet.add(`${g.student_id}:${g.subject_id}`);
    });

    // For each group-subject combination, count total students and captured
    // Include subjects that have teacher assignments OR match the group's grade
    for (const g of groups) {
      const groupStudents = (studentsRaw ?? []).filter((s: any) => s.group_id === g.id);
      for (const s of subjects) {
        // Show if teacher assigned OR subject grade matches group grade
        if (!(teacherMap[`${g.id}-${s.id}`]?.length) && s.grade !== g.grade) continue;
        const total = groupStudents.length;
        let captured = 0;
        for (const st of groupStudents) {
          if (capturedSet.has(`${st.id}:${s.id}`)) captured++;
        }
        avance.push({ group_id: g.id, subject_id: s.id, total_students: total, captured });
      }
    }
  }

  /* ── Filter for profesor role: only their assignments ── */
  let filteredGroups = groups;
  let filteredSubjects = subjects;
  let filteredAvance = avance;
  let filteredTeacherMap = teacherMap;

  if (effectiveProfile.role === "profesor") {
    const myAssignments = (assignmentsRaw ?? []).filter(
      (a: any) => a.teacher_id === user.id
    );
    const myGroupIds = new Set(myAssignments.map((a: any) => a.group_id));
    const mySubjectIds = new Set(myAssignments.map((a: any) => a.subject_id));
    const myKeys = new Set(myAssignments.map((a: any) => `${a.group_id}-${a.subject_id}`));

    filteredGroups = groups.filter((g) => myGroupIds.has(g.id));
    // Include discipline subjects (counts_for_avg === false) for assigned groups
    filteredSubjects = subjects.filter((s) =>
      mySubjectIds.has(s.id) || !s.counts_for_avg
    );
    filteredAvance = avance.filter((a) =>
      myKeys.has(`${a.group_id}-${a.subject_id}`) || myGroupIds.has(a.group_id)
    );
    filteredTeacherMap = Object.fromEntries(
      Object.entries(teacherMap).filter(([k]) => myKeys.has(k))
    );
  }

  return (
    <Navbar userName={effectiveProfile.full_name} userRole={effectiveProfile.role}>
      <main className="page-content space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Captura de calificaciones
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Ciclo escolar {schoolYear?.name ?? "—"}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${
              periodoAbierto
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {periodoAbierto ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Captura abierta · {periodoAbierto.name}
              </>
            ) : (
              "Captura cerrada"
            )}
          </span>
        </div>

        {!filteredGroups.length ? (
          <div className="card border-dashed p-10 text-center text-slate-400">
            {effectiveProfile.role === "profesor"
              ? "No tienes grupos asignados todavía. Pide a Dirección que te asigne tus materias."
              : "No hay grupos registrados en el ciclo actual."}
          </div>
        ) : (
          <CapturaCliente
            groups={filteredGroups}
            subjects={filteredSubjects}
            avance={filteredAvance}
            teacherMap={filteredTeacherMap}
            studentCounts={studentCounts}
          />
        )}
      </main>
    </Navbar>
  );
}
