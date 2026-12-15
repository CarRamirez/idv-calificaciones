import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const studentId = req.nextUrl.searchParams.get("studentId");
  if (!studentId) {
    return NextResponse.json({ error: "studentId requerido" }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  // Get student + group
  const { data: student } = await supabase
    .from("students")
    .select("id, full_name, list_num, curp, group_id")
    .eq("id", studentId)
    .single();

  if (!student) {
    return NextResponse.json({ error: "Alumno no encontrado" }, { status: 404 });
  }

  const { data: group } = await supabase
    .from("groups")
    .select("id, grade, letter")
    .eq("id", student.group_id)
    .single();

  if (!group) {
    return NextResponse.json({ error: "Grupo no encontrado" }, { status: 404 });
  }

  // Subjects for the grade
  const { data: subjects } = await supabase
    .from("subjects")
    .select("id, name, short_name, counts_for_avg, sort_order")
    .eq("grade", group.grade)
    .order("sort_order");

  // Student's grades
  const { data: grades } = await supabase
    .from("grades")
    .select("subject_id, period, score, absences")
    .eq("student_id", student.id);

  // Build grade map
  const gradeMap: Record<string, Record<number, { score: number | null; absences: number }>> = {};
  (grades || []).forEach((g: any) => {
    if (!gradeMap[g.subject_id]) gradeMap[g.subject_id] = {};
    gradeMap[g.subject_id][g.period] = {
      score: g.score,
      absences: g.absences,
    };
  });

  return NextResponse.json({
    student: {
      id: student.id,
      full_name: student.full_name,
      list_num: student.list_num,
    },
    group: { grade: group.grade, letter: group.letter },
    subjects: (subjects || []).map((s: any) => ({
      id: s.id,
      name: s.name,
      short_name: s.short_name,
      counts_for_avg: s.counts_for_avg,
      sort_order: s.sort_order,
    })),
    gradeMap,
  });
}
