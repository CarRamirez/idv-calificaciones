import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getEffectiveProfile } from "@/lib/impersonation";
import { NextResponse } from "next/server";

// Subjects excluded from progress counts (penalty/infraction + tutoría)
const EXCLUDED_FROM_PROGRESS = new Set(["TAR", "INAS", "INC", "TUT"]);

// Paginated fetch to bypass Supabase 1000-row default limit
async function fetchPaginated(supabase: any, queryBuilder: () => any): Promise<any[]> {
  const pageSize = 1000;
  let all: any[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await queryBuilder()
      .range(from, from + pageSize - 1);
    if (error) { console.error("fetchPaginated error:", error.message); break; }
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

export async function GET() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "No auth" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  if (!profile) return NextResponse.json({ error: "No profile" }, { status: 401 });

  const { effectiveProfile } = await getEffectiveProfile(user.id, profile);
  const isAdmin = ["superadmin", "admin"].includes(effectiveProfile.role) || effectiveProfile.role === "direccion" || effectiveProfile.role === "profesor";

  if (!isAdmin) return NextResponse.json({ error: "No access" }, { status: 403 });

  // ── Get active period ──
  const { data: periods } = await supabase
    .from("evaluation_periods")
    .select("id, period_number, name, is_open, open_date, close_date, school_years!inner(is_current)")
    .eq("school_years.is_current", true)
    .order("period_number");

  const now = new Date();
  const allPeriods = (periods || []).map((p: any) => {
    let effectively_open = p.is_open;
    if (effectively_open && p.open_date) effectively_open = now >= new Date(p.open_date);
    if (effectively_open && p.close_date) effectively_open = now <= new Date(p.close_date);
    return { ...p, effectively_open };
  });

  const activePeriod = allPeriods.find((p: any) => p.effectively_open);

  // ── Get all groups ──
  const { data: groups } = await supabase
    .from("groups")
    .select("id, grade, letter, school_years!inner(is_current)")
    .eq("school_years.is_current", true)
    .neq("letter", "Bajas")
    .order("grade")
    .order("letter");

  // ── Get all teacher assignments ──
  const { data: assignments } = await supabase
    .from("teacher_assignments")
    .select("id, teacher_id, subject_id, group_id, profiles:teacher_id(full_name), subjects(id, name, short_name, grade, counts_for_avg), groups(id, grade, letter)");

  // ── Get active students ──
  const { data: students } = await supabase
    .from("students")
    .select("id, group_id, full_name")
    .eq("status", "activo");

  // Students by group (reused)
  const studentsByGroup: Record<string, any[]> = {};
  (students || []).forEach((s: any) => {
    if (!studentsByGroup[s.group_id]) studentsByGroup[s.group_id] = [];
    studentsByGroup[s.group_id].push(s);
  });

  // ══════════════════════════════════════════════
  // 1) CAPTURE ALERTS — teachers with incomplete capture
  // ══════════════════════════════════════════════
  let captureAlerts: any[] = [];

  if (activePeriod && assignments && students) {
    const gradesData = await fetchPaginated(supabase, () =>
      supabase
        .from("grades")
        .select("student_id, subject_id, score")
        .eq("period", activePeriod.period_number)
        .not("score", "is", null)
        .order("student_id")
    );

    const gradedSet = new Set(
      gradesData.map((g: any) => `${g.student_id}-${g.subject_id}`)
    );

    const teacherProgress: Record<string, {
      name: string;
      assignments: { group: string; subject: string; captured: number; total: number }[];
    }> = {};

    (assignments || []).forEach((a: any) => {
      if (!a.subjects || !a.groups || !a.profiles) return;
      // Skip excluded subjects from progress counts
      if (EXCLUDED_FROM_PROGRESS.has(a.subjects.short_name)) return;
      const groupStudents = studentsByGroup[a.groups.id] || [];
      const total = groupStudents.length;
      if (total === 0) return;

      const captured = groupStudents.filter(
        (s: any) => gradedSet.has(`${s.id}-${a.subjects.id}`)
      ).length;

      const tid = a.teacher_id;
      if (!teacherProgress[tid]) {
        teacherProgress[tid] = { name: a.profiles.full_name, assignments: [] };
      }
      teacherProgress[tid].assignments.push({
        group: `${a.groups.grade}°${a.groups.letter}`,
        subject: a.subjects.short_name || a.subjects.name,
        captured,
        total,
      });
    });

    captureAlerts = Object.entries(teacherProgress)
      .map(([tid, info]) => {
        const pending = info.assignments.filter((a) => a.captured < a.total);
        const totalExpected = info.assignments.reduce((s, a) => s + a.total, 0);
        const totalCaptured = info.assignments.reduce((s, a) => s + a.captured, 0);
        const pct = totalExpected > 0 ? Math.round((totalCaptured / totalExpected) * 100) : 100;
        return {
          teacherId: tid,
          teacherName: info.name,
          pct,
          totalCaptured,
          totalExpected,
          pendingDetails: pending.map((p) => `${p.group} ${p.subject} (${p.captured}/${p.total})`),
        };
      })
      .sort((a, b) => a.pct - b.pct);
  }

  // ══════════════════════════════════════════════
  // 2) PERFORMANCE STATS — averages and at-risk students
  //    Uses ALL grades (all periods) to compute trimester →
  //    curricular → general averages, matching concentrado logic.
  //    Works regardless of whether a period is currently open.
  // ══════════════════════════════════════════════
  const performanceByGroup: any[] = [];

  const PERF_TRIMESTERS = [
    { periods: [1, 2] },
    { periods: [3, 4] },
    { periods: [5, 6, 7, 8] },
  ];

  function getSubjectCurricular(
    periodScores: Record<number, number>
  ): number | null {
    const trimAvgs: number[] = [];
    for (const t of PERF_TRIMESTERS) {
      const scores = t.periods
        .map((p) => periodScores[p])
        .filter((s): s is number => s != null);
      if (scores.length > 0) {
        trimAvgs.push(scores.reduce((a, b) => a + b, 0) / scores.length);
      }
    }
    if (trimAvgs.length === 0) return null;
    return trimAvgs.reduce((a, b) => a + b, 0) / trimAvgs.length;
  }

  if (groups && students) {
    // Fetch ALL grades across all periods for active students
    const allGrades = await fetchPaginated(supabase, () =>
      supabase
        .from("grades")
        .select("student_id, subject_id, period, score")
        .not("score", "is", null)
        .order("student_id")
    );

    const { data: subjects } = await supabase
      .from("subjects")
      .select("id, name, short_name, grade, counts_for_avg");

    const countingSubjects = new Set(
      (subjects || []).filter((s: any) => s.counts_for_avg).map((s: any) => s.id)
    );

    const subjectMap: Record<string, any> = {};
    (subjects || []).forEach((s: any) => { subjectMap[s.id] = s; });

    // Build nested map: student → subject → period → score
    const gradesByStudent: Record<string, Record<string, Record<number, number>>> = {};
    allGrades.forEach((g: any) => {
      if (!gradesByStudent[g.student_id]) gradesByStudent[g.student_id] = {};
      if (!gradesByStudent[g.student_id][g.subject_id]) gradesByStudent[g.student_id][g.subject_id] = {};
      gradesByStudent[g.student_id][g.subject_id][g.period] = g.score;
    });

    // Identify penalty subjects by grade for totals
    const penaltySubjectsByGrade: Record<number, { id: string; short_name: string }[]> = {};
    (subjects || []).forEach((s: any) => {
      if (["TAR", "INAS", "INC"].includes(s.short_name)) {
        if (!penaltySubjectsByGrade[s.grade]) penaltySubjectsByGrade[s.grade] = [];
        penaltySubjectsByGrade[s.grade].push({ id: s.id, short_name: s.short_name });
      }
    });

    // Helper: compute per-period average for a group's curricular subjects
    const getGroupPeriodAvg = (
      grpStudents: any[],
      period: number
    ): { avg: number | null; atRiskCount: number } => {
      let totalAvg = 0;
      let avgCount = 0;
      let atRisk = 0;
      grpStudents.forEach((s: any) => {
        const sGrades = gradesByStudent[s.id] || {};
        let sum = 0;
        let cnt = 0;
        Object.entries(sGrades).forEach(([subId, periodScores]) => {
          if (countingSubjects.has(subId)) {
            const score = periodScores[period];
            if (score != null) { sum += score; cnt++; }
          }
        });
        if (cnt > 0) {
          const avg = sum / cnt;
          totalAvg += avg;
          avgCount++;
          if (avg < 6) atRisk++;
        }
      });
      return {
        avg: avgCount > 0 ? Math.round((totalAvg / avgCount) * 10) / 10 : null,
        atRiskCount: atRisk,
      };
    }

    // Helper: compute per-trimester average for a group
    const getGroupTrimesterAvg = (
      grpStudents: any[],
      trimester: { periods: number[] }
    ): { avg: number | null; atRiskCount: number } => {
      let totalAvg = 0;
      let avgCount = 0;
      let atRisk = 0;
      grpStudents.forEach((s: any) => {
        const sGrades = gradesByStudent[s.id] || {};
        let sum = 0;
        let cnt = 0;
        Object.entries(sGrades).forEach(([subId, periodScores]) => {
          if (countingSubjects.has(subId)) {
            const scores = trimester.periods
              .map((p) => periodScores[p])
              .filter((sc): sc is number => sc != null);
            if (scores.length > 0) {
              sum += scores.reduce((a, b) => a + b, 0) / scores.length;
              cnt++;
            }
          }
        });
        if (cnt > 0) {
          const avg = sum / cnt;
          totalAvg += avg;
          avgCount++;
          if (avg < 6) atRisk++;
        }
      });
      return {
        avg: avgCount > 0 ? Math.round((totalAvg / avgCount) * 10) / 10 : null,
        atRiskCount: atRisk,
      };
    }

    (groups || []).forEach((g: any) => {
      const grpStudents = studentsByGroup[g.id] || [];
      if (grpStudents.length === 0) return;

      let totalAvg = 0;
      let avgCount = 0;
      let atRiskCount = 0;
      const atRiskStudents: { id: string; name: string; avg: number }[] = [];
      const subjectFailCounts: Record<string, number> = {};

      grpStudents.forEach((s: any) => {
        const sGrades = gradesByStudent[s.id] || {};
        let sum = 0;
        let cnt = 0;

        // For each counting subject, compute curricular average (trimester → general)
        Object.entries(sGrades).forEach(([subId, periodScores]) => {
          if (countingSubjects.has(subId)) {
            const curricular = getSubjectCurricular(periodScores);
            if (curricular !== null) {
              sum += curricular;
              cnt++;
              if (curricular < 6) {
                subjectFailCounts[subId] = (subjectFailCounts[subId] || 0) + 1;
              }
            }
          }
        });

        if (cnt > 0) {
          const avg = sum / cnt;
          totalAvg += avg;
          avgCount++;
          if (avg < 6) {
            atRiskCount++;
            atRiskStudents.push({
              id: s.id,
              name: s.full_name,
              avg: Math.round(avg * 10) / 10,
            });
          }
        }
      });

      // Sort at-risk students by average ascending (lowest first)
      atRiskStudents.sort((a, b) => a.avg - b.avg);

      const failingSubjects = Object.entries(subjectFailCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3)
        .map(([subId, count]) => ({
          name: subjectMap[subId]?.short_name || subjectMap[subId]?.name || "?",
          count,
        }));

      // Penalty totals for this group (TAR, INAS, INC) — sum across all periods
      const penaltyTotals: { name: string; total: number }[] = [];
      (penaltySubjectsByGrade[g.grade] || []).forEach((ps) => {
        let total = 0;
        grpStudents.forEach((s: any) => {
          const periodScores = gradesByStudent[s.id]?.[ps.id];
          if (periodScores) {
            Object.values(periodScores).forEach((score) => {
              if (score != null) total += score as number;
            });
          }
        });
        penaltyTotals.push({ name: ps.short_name, total });
      });

      // Per-period averages (mensual)
      const periodAvgs: Record<number, { avg: number | null; atRiskCount: number }> = {};
      [1, 2, 3, 4, 5, 6, 7, 8].forEach((p) => {
        periodAvgs[p] = getGroupPeriodAvg(grpStudents, p);
      });

      // Per-trimester averages
      const trimesterAvgs: Record<number, { avg: number | null; atRiskCount: number }> = {};
      PERF_TRIMESTERS.forEach((t, idx) => {
        trimesterAvgs[idx + 1] = getGroupTrimesterAvg(grpStudents, t);
      });

      performanceByGroup.push({
        groupId: g.id,
        grade: g.grade,
        letter: g.letter,
        label: `${g.grade}°${g.letter}`,
        studentCount: grpStudents.length,
        avgScore: avgCount > 0 ? Math.round((totalAvg / avgCount) * 10) / 10 : null,
        atRiskCount,
        atRiskStudents,
        failingSubjects,
        penaltyTotals,
        periodAvgs,
        trimesterAvgs,
      });
    });
  }

  // ══════════════════════════════════════════════
  // 3) PERIODS TIMELINE
  // ══════════════════════════════════════════════
  // ── Per-period capture progress ──
  const periodCaptureProgress: Record<number, { entered: number; total: number }> = {};

  if (groups && students) {
    // Get subjects for progress (exclude TAR, INAS, INC, TUT)
    const { data: progSubjects } = await supabase
      .from("subjects")
      .select("id, short_name, grade");

    const curricularIds = new Set<string>();
    const subjectCountByGrade: Record<number, number> = {};
    (progSubjects || []).forEach((s: any) => {
      if (!EXCLUDED_FROM_PROGRESS.has(s.short_name)) {
        curricularIds.add(s.id);
        subjectCountByGrade[s.grade] = (subjectCountByGrade[s.grade] || 0) + 1;
      }
    });

    // Students per grade
    const studentsPerGrade: Record<number, number> = {};
    (students || []).forEach((s: any) => {
      const grp = (groups || []).find((g: any) => g.id === s.group_id);
      if (grp) {
        studentsPerGrade[grp.grade] = (studentsPerGrade[grp.grade] || 0) + 1;
      }
    });

    // Total expected per period (same for all periods)
    let totalExpectedPerPeriod = 0;
    [1, 2, 3].forEach((grade) => {
      totalExpectedPerPeriod += (studentsPerGrade[grade] || 0) * (subjectCountByGrade[grade] || 0);
    });

    // Count entered grades per period (only curricular subjects with non-null score, only active students)
    const activeStudentIds = new Set((students || []).map((s: any) => s.id));

    const allPeriodsGrades = await fetchPaginated(supabase, () =>
      supabase
        .from("grades")
        .select("period, subject_id, student_id")
        .not("score", "is", null)
        .order("period")
    );

    const enteredByPeriod: Record<number, number> = {};
    allPeriodsGrades.forEach((g: any) => {
      if (curricularIds.has(g.subject_id) && activeStudentIds.has(g.student_id)) {
        enteredByPeriod[g.period] = (enteredByPeriod[g.period] || 0) + 1;
      }
    });

    for (let p = 1; p <= 8; p++) {
      periodCaptureProgress[p] = {
        entered: enteredByPeriod[p] || 0,
        total: totalExpectedPerPeriod,
      };
    }
  }

  const periodsTimeline = allPeriods.map((p: any) => ({
    id: p.id,
    period_number: p.period_number,
    name: p.name,
    is_open: p.is_open,
    effectively_open: p.effectively_open,
    open_date: p.open_date,
    close_date: p.close_date,
    capture: periodCaptureProgress[p.period_number] || { entered: 0, total: 0 },
  }));

  return NextResponse.json({
    activePeriod: activePeriod
      ? { period_number: activePeriod.period_number, name: activePeriod.name }
      : null,
    captureAlerts,
    performanceByGroup,
    periodsTimeline,
  });
}
