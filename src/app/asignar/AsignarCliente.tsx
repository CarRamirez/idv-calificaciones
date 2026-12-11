"use client";

import { useState, useMemo, useCallback } from "react";

type Group = { id: string; grade: number; letter: string };
type Subject = { id: string; name: string; short_name: string; grade: number; sort_order: number; counts_for_avg: boolean };
type Teacher = { id: string; full_name: string; role: string };
type Assignment = { id: string; teacher_id: string; group_id: string; subject_id: string };

type Props = {
  groups: Group[];
  subjects: Subject[];
  teachers: Teacher[];
  assignments: Assignment[];
};

const ROLE_LABEL: Record<string, string> = {
  profesor: "",
  direccion: "(Dir.)",
  secretaria: "(Sec.)",
};

const GRADE_COLORS: Record<number, { chip: string; active: string }> = {
  1: { chip: "bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200", active: "bg-blue-600 text-white border border-blue-600" },
  2: { chip: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200", active: "bg-emerald-600 text-white border border-emerald-600" },
  3: { chip: "bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200", active: "bg-purple-600 text-white border border-purple-600" },
};

/** Shorten a full_name: "MARIA BRENDA ESTRADA LOPEZ" → "M. BRENDA E." */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 2) return name;
  // First name initial + second name + last name initial
  return `${parts[0][0]}. ${parts[1]} ${parts[2]?.[0] || ""}.`.toUpperCase();
}

export default function AsignarCliente({ groups, subjects, teachers, assignments: initialAssignments }: Props) {
  const [selectedGrade, setSelectedGrade] = useState<number | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>(initialAssignments);
  const [saving, setSaving] = useState<string | null>(null);
  const [soloSinMaestro, setSoloSinMaestro] = useState(false);
  const [bulkSubject, setBulkSubject] = useState<string | null>(null);
  const [bulkTeacher, setBulkTeacher] = useState("");
  const [showBulkModal, setShowBulkModal] = useState(false);
  // Mobile view
  const [mobileSubject, setMobileSubject] = useState<string | null>(null);

  const availableGrades = useMemo(() => {
    const gs = Array.from(new Set(groups.map((g) => g.grade))).sort();
    return gs;
  }, [groups]);

  const filteredGroups = useMemo(() => {
    if (!selectedGrade) return groups;
    return groups.filter((g) => g.grade === selectedGrade);
  }, [groups, selectedGrade]);

  const filteredSubjects = useMemo(() => {
    if (!selectedGrade) return subjects;
    return subjects.filter((s) => s.grade === selectedGrade);
  }, [subjects, selectedGrade]);

  // Build assignment map: `${group_id}-${subject_id}` -> array of assignments
  const assignmentMap = useMemo(() => {
    const map: Record<string, { id: string; teacher_id: string }[]> = {};
    for (const a of assignments) {
      const key = `${a.group_id}-${a.subject_id}`;
      if (!map[key]) map[key] = [];
      map[key].push({ id: a.id, teacher_id: a.teacher_id });
    }
    return map;
  }, [assignments]);

  // Teacher lookup
  const teacherById = useMemo(() => {
    const map: Record<string, Teacher> = {};
    for (const t of teachers) map[t.id] = t;
    return map;
  }, [teachers]);

  const getAssignments = (groupId: string, subjectId: string) => {
    return assignmentMap[`${groupId}-${subjectId}`] || [];
  };

  // Add a teacher to a group-subject
  const handleAdd = useCallback(async (groupId: string, subjectId: string, teacherId: string) => {
    if (!teacherId) return;
    const key = `${groupId}-${subjectId}`;
    setSaving(key);
    try {
      const res = await fetch("/api/admin/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacher_id: teacherId, group_id: groupId, subject_id: subjectId }),
      });
      const data = await res.json();
      if (res.ok) {
        setAssignments((prev) => [...prev, { id: data.id || crypto.randomUUID(), teacher_id: teacherId, group_id: groupId, subject_id: subjectId }]);
      }
    } catch (err) {
      console.error("Error adding assignment:", err);
    } finally {
      setSaving(null);
    }
  }, []);

  // Remove a specific assignment by its ID
  const handleRemove = useCallback(async (assignmentId: string, groupId: string, subjectId: string) => {
    const key = `${groupId}-${subjectId}`;
    setSaving(key);
    try {
      await fetch("/api/admin/assignments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: assignmentId }),
      });
      setAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
    } catch (err) {
      console.error("Error removing assignment:", err);
    } finally {
      setSaving(null);
    }
  }, []);

  // For bulk assign — need to know which grade section owns the bulk subject
  const bulkGradeGroups = useMemo(() => {
    if (!bulkSubject) return filteredGroups;
    const sub = subjects.find((s) => s.id === bulkSubject);
    if (!sub) return filteredGroups;
    if (selectedGrade) return filteredGroups;
    return groups.filter((g) => g.grade === sub.grade);
  }, [bulkSubject, subjects, groups, selectedGrade, filteredGroups]);

  const handleBulkAssign = useCallback(async () => {
    if (!bulkSubject || !bulkTeacher) return;
    setSaving("bulk");
    try {
      for (const g of bulkGradeGroups) {
        // Only add if not already assigned
        const existing = getAssignments(g.id, bulkSubject);
        if (!existing.some((a) => a.teacher_id === bulkTeacher)) {
          await handleAdd(g.id, bulkSubject, bulkTeacher);
        }
      }
    } finally {
      setSaving(null);
      setShowBulkModal(false);
      setBulkSubject(null);
      setBulkTeacher("");
    }
  }, [bulkSubject, bulkTeacher, bulkGradeGroups, handleAdd, getAssignments]);

  const openBulkModal = (subjectId: string) => {
    setBulkSubject(subjectId);
    setBulkTeacher("");
    setShowBulkModal(true);
  };

  // Grade sections: when "Todos", compute per-grade; when filtered, single section
  const gradeSections = useMemo(() => {
    if (selectedGrade) {
      return [{ grade: selectedGrade, groups: filteredGroups, subjects: filteredSubjects }];
    }
    return availableGrades.map((g) => ({
      grade: g,
      groups: groups.filter((gr) => gr.grade === g),
      subjects: subjects.filter((s) => s.grade === g),
    }));
  }, [selectedGrade, availableGrades, groups, subjects, filteredGroups, filteredSubjects]);

  // Stats — sum across grade sections so we don't count cross-grade cells
  const { totalCells, filledCells } = useMemo(() => {
    let total = 0;
    let filled = 0;
    for (const sec of gradeSections) {
      total += sec.groups.length * sec.subjects.length;
      for (const g of sec.groups) {
        filled += sec.subjects.filter((s) => getAssignments(g.id, s.id).length > 0).length;
      }
    }
    return { totalCells: total, filledCells: filled };
  }, [gradeSections, assignmentMap]);
  const pct = totalCells > 0 ? Math.round((filledCells / totalCells) * 100) : 0;

  // Mobile subject for card view
  const mobileFilteredSubject = mobileSubject ? subjects.find((s) => s.id === mobileSubject) : null;

  /** Render the multi-teacher cell content */
  const renderCell = (groupId: string, subjectId: string) => {
    const key = `${groupId}-${subjectId}`;
    const assigned = getAssignments(groupId, subjectId);
    const isSaving = saving === key;
    const assignedIds = new Set(assigned.map((a) => a.teacher_id));
    const availableTeachers = teachers.filter((t) => !assignedIds.has(t.id));

    return (
      <div className={`flex flex-wrap items-center gap-1 min-w-[130px] ${isSaving ? "opacity-50" : ""}`}>
        {assigned.map((a) => {
          const t = teacherById[a.teacher_id];
          if (!t) return null;
          const label = shortName(t.full_name);
          const roleTag = ROLE_LABEL[t.role];
          return (
            <span
              key={a.id}
              className="inline-flex items-center gap-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-medium rounded-md px-1.5 py-0.5 leading-tight"
              title={`${t.full_name}${roleTag ? ` ${roleTag}` : ""}`}
            >
              {label}{roleTag ? ` ${roleTag}` : ""}
              <button
                onClick={() => handleRemove(a.id, groupId, subjectId)}
                disabled={isSaving}
                className="ml-0.5 text-indigo-400 hover:text-red-500 font-bold leading-none"
                title="Quitar"
              >
                ×
              </button>
            </span>
          );
        })}
        {availableTeachers.length > 0 && (
          <select
            value=""
            onChange={(e) => { if (e.target.value) handleAdd(groupId, subjectId, e.target.value); }}
            disabled={isSaving}
            className={`text-[10px] rounded-md border px-1 py-0.5 transition-colors ${
              assigned.length === 0
                ? "border-amber-200 bg-amber-50/50 text-slate-400 w-full"
                : "border-slate-200 bg-white text-indigo-500 w-[28px] cursor-pointer"
            } focus:ring-1 focus:ring-indigo-300 focus:border-indigo-300`}
            title="Agregar maestro"
          >
            <option value="">{assigned.length === 0 ? "—" : "+"}</option>
            {availableTeachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name}{ROLE_LABEL[t.role] ? ` ${ROLE_LABEL[t.role]}` : ""}
              </option>
            ))}
          </select>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Grade chips */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500 mr-1">Grado:</span>
        <button
          onClick={() => setSelectedGrade(null)}
          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
            selectedGrade === null
              ? "bg-slate-700 text-white border border-slate-700"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          Todos
        </button>
        {availableGrades.map((g) => {
          const colors = GRADE_COLORS[g] || GRADE_COLORS[1];
          return (
            <button
              key={g}
              onClick={() => setSelectedGrade(g)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                selectedGrade === g ? colors.active : colors.chip
              }`}
            >
              {g}°
            </button>
          );
        })}
      </div>

      {/* Stats bar */}
      <div className="flex items-center gap-3 text-xs text-slate-500">
        <span>{groups.length} grupos</span>
        <span>·</span>
        <span>{selectedGrade ? filteredSubjects.length : subjects.length} materias</span>
        <span>·</span>
        <span className="font-medium">{filledCells}/{totalCells} asignadas ({pct}%)</span>
        <label className="flex items-center gap-1.5 ml-auto cursor-pointer">
          <input
            type="checkbox"
            checked={soloSinMaestro}
            onChange={(e) => setSoloSinMaestro(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          Solo sin maestro
        </label>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-indigo-500 rounded-full transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Desktop tables — one per grade section */}
      <div className="hidden md:block space-y-6">
        {gradeSections.map((sec) => {
          const gradeLabel = sec.grade === 1 ? "text-blue-600" : sec.grade === 2 ? "text-emerald-600" : "text-purple-600";
          // Per-section stats
          const secTotal = sec.groups.length * sec.subjects.length;
          const secFilled = sec.groups.reduce((acc, g) => acc + sec.subjects.filter((s) => getAssignments(g.id, s.id).length > 0).length, 0);
          const secPct = secTotal > 0 ? Math.round((secFilled / secTotal) * 100) : 0;

          return (
            <div key={sec.grade}>
              {/* Grade section header (only when showing all grades) */}
              {!selectedGrade && (
                <div className="flex items-center gap-3 mb-2">
                  <h2 className={`text-sm font-bold ${gradeLabel}`}>{sec.grade}° Grado</h2>
                  <span className="text-[10px] text-slate-400">{secFilled}/{secTotal} ({secPct}%)</span>
                  <div className="flex-1 h-1 bg-slate-100 rounded-full overflow-hidden max-w-[120px]">
                    <div className="h-full bg-indigo-400 rounded-full transition-all duration-500" style={{ width: `${secPct}%` }} />
                  </div>
                </div>
              )}
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="text-left px-3 py-2.5 font-semibold text-slate-600 sticky left-0 bg-slate-50 z-10 min-w-[80px]">
                        Grupo
                      </th>
                      {sec.subjects.map((s) => (
                        <th key={s.id} className="text-center px-1.5 py-2.5 font-medium text-slate-600 min-w-[150px]">
                          <div className="flex flex-col items-center gap-0.5">
                            <span title={s.name}>{s.short_name || s.name}</span>
                            <button
                              onClick={() => openBulkModal(s.id)}
                              className="text-[10px] text-indigo-500 hover:text-indigo-700 hover:underline font-normal"
                              title="Llenar columna"
                            >
                              Llenar ▼
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sec.groups.map((g) => {
                      const gradeColor = g.grade === 1 ? "text-blue-600" : g.grade === 2 ? "text-emerald-600" : "text-purple-600";
                      const hasEmpty = sec.subjects.some((s) => getAssignments(g.id, s.id).length === 0);
                      if (soloSinMaestro && !hasEmpty) return null;
                      return (
                        <tr key={g.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                          <td className={`px-3 py-1.5 font-semibold sticky left-0 bg-white z-10 ${gradeColor}`}>
                            {g.grade}°{g.letter}
                          </td>
                          {sec.subjects.map((s) => {
                            const assigned = getAssignments(g.id, s.id);
                            if (soloSinMaestro && assigned.length > 0) return <td key={s.id} className="px-1 py-1" />;
                            return (
                              <td key={s.id} className="px-1 py-1">
                                {renderCell(g.id, s.id)}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {/* Mobile view */}
      <div className="md:hidden space-y-3">
        <select
          value={mobileSubject || ""}
          onChange={(e) => setMobileSubject(e.target.value || null)}
          className="input-field text-sm w-full"
        >
          <option value="">— Seleccionar materia —</option>
          {gradeSections.map((sec) => (
            <optgroup key={sec.grade} label={`${sec.grade}° Grado`}>
              {sec.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.short_name || s.name}</option>
              ))}
            </optgroup>
          ))}
        </select>

        {mobileFilteredSubject && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">{mobileFilteredSubject.name}</h3>
              <button
                onClick={() => openBulkModal(mobileFilteredSubject.id)}
                className="text-xs text-indigo-600 hover:underline"
              >
                Llenar todos ▼
              </button>
            </div>
            {groups.filter((g) => g.grade === mobileFilteredSubject.grade).map((g) => {
              const assigned = getAssignments(g.id, mobileFilteredSubject.id);
              if (soloSinMaestro && assigned.length > 0) return null;
              const gradeColor = g.grade === 1 ? "text-blue-600" : g.grade === 2 ? "text-emerald-600" : "text-purple-600";
              return (
                <div key={g.id} className="bg-white rounded-lg border border-slate-200 px-3 py-2 space-y-1.5">
                  <span className={`font-semibold text-sm ${gradeColor}`}>{g.grade}°{g.letter}</span>
                  <div className="flex flex-wrap items-center gap-1">
                    {assigned.map((a) => {
                      const t = teacherById[a.teacher_id];
                      if (!t) return null;
                      return (
                        <span key={a.id} className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 text-xs font-medium rounded-md px-2 py-0.5">
                          {t.full_name}{ROLE_LABEL[t.role] ? ` ${ROLE_LABEL[t.role]}` : ""}
                          <button
                            onClick={() => handleRemove(a.id, g.id, mobileFilteredSubject.id)}
                            className="text-indigo-400 hover:text-red-500 font-bold"
                          >×</button>
                        </span>
                      );
                    })}
                    <select
                      value=""
                      onChange={(e) => { if (e.target.value) handleAdd(g.id, mobileFilteredSubject.id, e.target.value); }}
                      className="text-xs rounded-md border border-slate-200 bg-white text-indigo-500 px-2 py-1 focus:ring-1 focus:ring-indigo-300"
                    >
                      <option value="">+ Agregar</option>
                      {teachers.filter((t) => !assigned.some((a) => a.teacher_id === t.id)).map((t) => (
                        <option key={t.id} value={t.id}>{t.full_name}{ROLE_LABEL[t.role] ? ` ${ROLE_LABEL[t.role]}` : ""}</option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bulk assign modal */}
      {showBulkModal && bulkSubject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full mx-4 p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-800">Agregar maestro a columna</h3>
            <p className="text-xs text-slate-500">
              Agregar un maestro a <strong>{subjects.find((s) => s.id === bulkSubject)?.name}</strong> en
              {` todos los grupos de ${subjects.find((s) => s.id === bulkSubject)?.grade}°`}.
              <br />
              <span className="text-slate-400">Si ya está asignado en un grupo, se omite.</span>
            </p>
            <select
              value={bulkTeacher}
              onChange={(e) => setBulkTeacher(e.target.value)}
              className="input-field text-sm w-full"
            >
              <option value="">— Seleccionar maestro —</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.full_name}{ROLE_LABEL[t.role] ? ` ${ROLE_LABEL[t.role]}` : ""}</option>
              ))}
            </select>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleBulkAssign}
                disabled={!bulkTeacher || saving === "bulk"}
                className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors"
              >
                {saving === "bulk" ? "Guardando…" : "Agregar a todos"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
