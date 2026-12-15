import { createServerSupabaseClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getEffectiveProfile } from "@/lib/impersonation";
import Navbar from "@/components/Navbar";
import Link from "next/link";
import ConcentradoTable from "@/components/ConcentradoTable";
import { fetchAllGrades } from "@/lib/fetch-all-grades";

type Props = {
  params: { groupId: string };
};

export default async function ConcentradoPage({ params }: Props) {
  const supabase = createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  if (!profile) redirect("/login");

  const { effectiveProfile } = await getEffectiveProfile(user.id, profile);

  const { data: group } = await supabase
    .from("groups")
    .select("id, grade, letter")
    .eq("id", params.groupId)
    .single();

  if (!group) redirect("/dashboard");

  // For teachers, get their assigned subject IDs for this group
  let teacherSubjectIds: string[] | null = null;
  if (effectiveProfile.role === "profesor") {
    const { data: assignments } = await supabase
      .from("teacher_assignments")
      .select("subject_id")
      .eq("teacher_id", user!.id)
      .eq("group_id", params.groupId);
    if (assignments && assignments.length > 0) {
      teacherSubjectIds = assignments.map((a) => a.subject_id);
    }
  }

  const { data: subjects } = await supabase
    .from("subjects")
    .select("id, name, short_name, counts_for_avg, sort_order")
    .eq("grade", group.grade)
    .order("sort_order");

  const { data: students } = await supabase
    .from("students")
    .select("id, full_name, list_num, curp")
    .eq("group_id", params.groupId)
    .eq("status", "activo")
    .order("full_name");

  const studentIds = (students || []).map((s) => s.id);
  const allGrades = studentIds.length > 0
    ? await fetchAllGrades(supabase, studentIds, {
        columns: "student_id, subject_id, period, score, absences",
      })
    : [];

  // Build grade map for client component
  const gradeMap: Record<
    string,
    Record<string, Record<number, { score: number | null; absences: number }>>
  > = {};
  allGrades.forEach((g) => {
    if (!gradeMap[g.student_id]) gradeMap[g.student_id] = {};
    if (!gradeMap[g.student_id][g.subject_id])
      gradeMap[g.student_id][g.subject_id] = {};
    gradeMap[g.student_id][g.subject_id][g.period] = {
      score: g.score,
      absences: g.absences,
    };
  });

  const safeSubjects = (subjects || []).map((s) => ({
    id: s.id,
    name: s.name,
    short_name: s.short_name,
    counts_for_avg: s.counts_for_avg,
  }));

  // Fetch active cambios internos into this group
  const { data: cambiosInternos } = await supabase
    .from("cambios_internos")
    .select("student_id, grupo_destino")
    .eq("grupo_destino", params.groupId)
    .is("fin", null);

  const safeStudents: { id: string; full_name: string; list_num: number; isCambioInterno?: boolean }[] = (students || []).map((s) => ({
    id: s.id,
    full_name: s.full_name,
    list_num: s.list_num,
  }));

  // Add cambio interno students from other groups
  if (cambiosInternos && cambiosInternos.length > 0) {
    const ciStudentIds = cambiosInternos.map((ci: any) => ci.student_id);
    const { data: ciStudents } = await supabase
      .from("students")
      .select("id, full_name")
      .in("id", ciStudentIds)
      .eq("status", "activo");

    (ciStudents || []).forEach((cs: any) => {
      safeStudents.push({
        id: cs.id,
        full_name: cs.full_name,
        list_num: 999,
        isCambioInterno: true,
      });
    });

    // Also fetch their grades
    const ciGrades = ciStudentIds.length > 0
      ? await fetchAllGrades(supabase, ciStudentIds, {
          columns: "student_id, subject_id, period, score, absences",
        })
      : [];
    ciGrades.forEach((g) => {
      if (!gradeMap[g.student_id]) gradeMap[g.student_id] = {};
      if (!gradeMap[g.student_id][g.subject_id]) gradeMap[g.student_id][g.subject_id] = {};
      gradeMap[g.student_id][g.subject_id][g.period] = { score: g.score, absences: g.absences };
    });
  }

  return (
      <Navbar userName={effectiveProfile.full_name} userRole={effectiveProfile.role}>

      <main className="max-w-full mx-auto px-4 sm:px-6 py-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Concentrado — {group.grade}° {group.letter}
            </h1>
            <p className="text-sm text-slate-500">
              Promedios por materia — Ciclo 2026-2027
            </p>
          </div>
          <Link href="/dashboard" className="btn-secondary text-sm">
            ← Volver
          </Link>
        </div>

        <ConcentradoTable
          groupName={`${group.grade}° ${group.letter}`}
          groupId={params.groupId}
          subjects={safeSubjects}
          students={safeStudents}
          gradeMap={gradeMap}
          teacherSubjectIds={teacherSubjectIds}
        />
      </main>
    </Navbar>
  );
}
