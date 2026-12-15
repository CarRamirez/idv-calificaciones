"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import Link from "next/link";

type Teacher = { id: string; full_name: string; email?: string; role?: string; label?: string };
type Group = { id: string; grade: number; letter: string };
type Subject = { id: string; name: string; short_name: string; grade: number };
type Assignment = { id: string; teacher_id: string; group_id: string; subject_id: string };
type BulkResult = { email: string; ok: boolean; error?: string };

export default function AdminProfesoresPage() {
  const supabase = createClient();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<{ full_name: string; role: string } | null>(null);
  const [effectiveProfile, setEffectiveProfile] = useState<{ full_name: string; role: string } | null>(null);

  useEffect(() => {
    fetch("/api/auth/effective-profile")
      .then((r) => r.json())
      .then((data) => { if (data.full_name) setEffectiveProfile(data); })
      .catch(() => {});
  }, []);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);

  // New teacher modal
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newRole, setNewRole] = useState<string>("profesor");
  const [newLabel, setNewLabel] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [newError, setNewError] = useState("");
  const [saving, setSaving] = useState(false);

  // CSV bulk upload
  const [showBulk, setShowBulk] = useState(false);
  const [csvPreview, setCsvPreview] = useState<{ full_name: string; email: string; password: string; role: string; label: string }[]>([]);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkResults, setBulkResults] = useState<BulkResult[] | null>(null);
  const [csvError, setCsvError] = useState("");

  // Assignment modal
  const [assignTeacher, setAssignTeacher] = useState<Teacher | null>(null);
  const [assignGroup, setAssignGroup] = useState("");
  const [assignSubjects, setAssignSubjects] = useState<string[]>([]);

  // Delete confirmation
  const [deleteTeacher, setDeleteTeacher] = useState<Teacher | null>(null);

  // Edit modal
  const [editTeacher, setEditTeacher] = useState<Teacher | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editLabel, setEditLabel] = useState("");
  const [editPass, setEditPass] = useState("");
  const [editShowPass, setEditShowPass] = useState(false);
  const [editError, setEditError] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/login"); return; }
      const { data: prof } = await supabase
        .from("profiles").select("full_name, role").eq("id", user.id).single();
      if (!prof) { router.push("/dashboard"); return; }
      // Always check via permissions API (respects impersonation)
      const permRes = await fetch("/api/auth/permissions");
      const { permissions } = await permRes.json();
      if (!permissions?.includes("profesores") && !permissions?.includes("*")) {
        router.push("/dashboard"); return;
      }
      setProfile(prof);

      const [grps, subs] = await Promise.all([
        supabase.from("groups").select("id, grade, letter").neq("letter", "Bajas").order("grade").order("letter"),
        supabase.from("subjects").select("id, name, short_name, grade").order("grade").order("sort_order"),
      ]);
      setGroups(grps.data || []);
      setSubjects(subs.data || []);
      setLoading(false);
    }
    init();
  }, []);

  const loadTeachers = useCallback(async () => {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, label")
      .order("full_name");
    setTeachers(data || []);
  }, []);

  const loadAssignments = useCallback(async () => {
    const res = await fetch("/api/admin/assignments");
    const data = await res.json();
    setAssignments(data.assignments || []);
  }, []);

  useEffect(() => { loadTeachers(); loadAssignments(); }, [loadTeachers, loadAssignments]);

  // Create teacher
  async function handleCreate() {
    if (!newName.trim() || !newEmail.trim() || !newPass.trim()) {
      setNewError("Todos los campos son obligatorios"); return;
    }
    if (newPass.length < 6) { setNewError("La contrasena debe tener al menos 6 caracteres"); return; }
    setSaving(true); setNewError("");

    const res = await fetch("/api/admin/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: newEmail.trim(), password: newPass, full_name: newName.trim(), role: newRole, label: newLabel.trim() || undefined }),
    });
    const data = await res.json();
    if (!res.ok) { setNewError(data.error || "Error al crear"); setSaving(false); return; }

    setSaving(false);
    setShowNew(false);
    setNewName(""); setNewEmail(""); setNewPass(""); setNewRole("profesor"); setNewLabel("");
    loadTeachers();
  }

  // Download CSV template
  function downloadTemplate() {
    const header = "nombre,correo,contrasena,perfil,etiqueta";
    const example = "JUAN PEREZ LOPEZ,juan.perez@ejemplo.com,Pass1234,profesor,Tecnologías - Sistemas IT";
    const blob = new Blob([header + "\n" + example + "\n"], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "plantilla_profesores.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  // CSV parsing
  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError("");
    setBulkResults(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        setCsvError("El archivo debe tener al menos un encabezado y una fila de datos");
        return;
      }

      // Parse header
      const sep = lines[0].includes(";") ? ";" : ",";
      const header = lines[0].split(sep).map((h) => h.trim().toLowerCase().replace(/"/g, ""));

      const nameIdx = header.findIndex((h) => h === "nombre" || h === "full_name" || h === "name");
      const emailIdx = header.findIndex((h) => h === "correo" || h === "email" || h === "mail");
      const passIdx = header.findIndex((h) => h === "contrasena" || h === "password" || h === "pass" || h === "contraseña");
      const roleIdx = header.findIndex((h) => h === "perfil" || h === "rol" || h === "role" || h === "profile");
      const labelIdx = header.findIndex((h) => h === "etiqueta" || h === "label" || h === "tag");

      if (nameIdx === -1 || emailIdx === -1 || passIdx === -1) {
        setCsvError("El CSV debe tener al menos las columnas: nombre, correo, contrasena");
        return;
      }

      const ROLE_MAP: Record<string, string> = {
        profesor: "profesor", teacher: "profesor", maestro: "profesor",
        admin: "admin", administrador: "admin",
        directora: "direccion", direccion: "direccion",
        viewer: "visor", observador: "visor",
      };
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
        const rawRole = roleIdx !== -1 ? (cols[roleIdx] || "").toLowerCase() : "";
        return {
          full_name: cols[nameIdx] || "",
          email: cols[emailIdx] || "",
          password: cols[passIdx] || "",
          role: ROLE_MAP[rawRole] || "profesor",
          label: labelIdx !== -1 ? (cols[labelIdx] || "") : "",
        };
      }).filter((r) => r.full_name || r.email);

      if (rows.length === 0) {
        setCsvError("No se encontraron filas validas en el archivo");
        return;
      }

      setCsvPreview(rows);
      setShowBulk(true);
    };
    reader.readAsText(file);
    // Reset input so same file can be re-selected
    e.target.value = "";
  }

  // Bulk upload
  async function handleBulkUpload() {
    setBulkUploading(true);
    setBulkResults(null);

    const res = await fetch("/api/admin/teachers/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teachers: csvPreview }),
    });
    const data = await res.json();
    setBulkUploading(false);

    if (!res.ok) {
      setCsvError(data.error || "Error en la carga");
      return;
    }

    setBulkResults(data.results);
    loadTeachers();
  }

  // Delete teacher
  async function handleDelete() {
    if (!deleteTeacher) return;
    await fetch("/api/admin/teachers", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: deleteTeacher.id }),
    });
    setDeleteTeacher(null);
    loadTeachers();
    loadAssignments();
  }

  // Open edit modal
  function openEditTeacher(t: Teacher) {
    setEditTeacher(t);
    setEditName(t.full_name);
    setEditEmail(t.email || "");
    setEditRole(t.role || "profesor");
    setEditLabel(t.label || "");
    setEditPass("");
    setEditShowPass(false);
    setEditError("");
  }

  // Save edit
  async function handleEditSave() {
    if (!editTeacher || !editName.trim()) {
      setEditError("El nombre es obligatorio"); return;
    }
    setEditSaving(true); setEditError("");

    const body: Record<string, any> = {
      id: editTeacher.id,
      full_name: editName.trim(),
      email: editEmail.trim() || undefined,
      role: editRole,
      label: editLabel.trim(),
    };
    if (editPass.trim()) {
      if (editPass.length < 6) {
        setEditError("La contraseña debe tener al menos 6 caracteres");
        setEditSaving(false); return;
      }
      body.password = editPass;
    }

    const res = await fetch("/api/admin/teachers", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) { setEditError(data.error || "Error al guardar"); setEditSaving(false); return; }

    setEditSaving(false);
    setEditTeacher(null);
    loadTeachers();
  }

  // Add assignment
  async function handleAddAssignment() {
    if (!assignTeacher || !assignGroup || assignSubjects.length === 0) return;
    // Single batch request instead of N sequential requests
    await fetch("/api/admin/assignments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teacher_id: assignTeacher.id,
        group_id: assignGroup,
        subject_ids: assignSubjects,
      }),
    });
    setAssignSubjects([]);
    loadAssignments();
  }

  // Remove assignment
  async function removeAssignment(id: string) {
    await fetch("/api/admin/assignments", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    loadAssignments();
  }

  function getTeacherAssignments(teacherId: string) {
    return assignments.filter((a) => a.teacher_id === teacherId);
  }

  function groupLabel(gId: string) {
    const g = groups.find((gr) => gr.id === gId);
    return g ? `${g.grade}${g.letter}` : "";
  }

  function subjectLabel(sId: string) {
    const s = subjects.find((su) => su.id === sId);
    return s ? s.short_name : "";
  }

  // Whether the effective user is a full admin (not directora_anita)
  const isFullAdmin = ["superadmin", "admin"].includes((effectiveProfile || profile)?.role ?? "");

  // Filter out admin users if the current effective role is not admin
  const visibleTeachers = isFullAdmin
    ? teachers
    : teachers.filter((t) => t.role !== "admin");

  const selectedGroupObj = groups.find((g) => g.id === assignGroup);
  const filteredSubjects = selectedGroupObj
    ? subjects.filter((s) => s.grade === selectedGroupObj.grade)
    : [];

  // --- Helper functions for card UI ---
  function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0]?.[0] || "?").toUpperCase();
  }

  function getRoleBadge(role?: string) {
    const map: Record<string, { label: string; bg: string; text: string }> = {
      superadmin: { label: "Superadmin", bg: "bg-purple-100", text: "text-purple-700" },
      admin: { label: "Admin", bg: "bg-purple-100", text: "text-purple-700" },
      direccion: { label: "Dirección", bg: "bg-emerald-100", text: "text-emerald-700" },
      profesor: { label: "Profesor", bg: "bg-teal-100", text: "text-teal-700" },
      secretaria: { label: "Secretaría", bg: "bg-amber-100", text: "text-amber-700" },
      visor: { label: "Visor", bg: "bg-blue-100", text: "text-blue-700" },
    };
    const r = map[role ?? ""] || { label: role || "—", bg: "bg-slate-100", text: "text-slate-600" };
    return r;
  }

  function getAvatarColor(name: string): string {
    const colors = [
      "from-blue-500 to-blue-600",
      "from-teal-500 to-teal-600",
      "from-indigo-500 to-indigo-600",
      "from-emerald-500 to-emerald-600",
      "from-violet-500 to-violet-600",
      "from-cyan-500 to-cyan-600",
      "from-sky-500 to-sky-600",
      "from-fuchsia-500 to-fuchsia-600",
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
  }

  // Group assignments by group for card display
  function getGroupedAssignments(teacherId: string) {
    const ta = getTeacherAssignments(teacherId);
    const grouped: Record<string, { groupId: string; label: string; subjects: { id: string; name: string }[] }> = {};
    ta.forEach((a) => {
      const gl = groupLabel(a.group_id);
      if (!grouped[a.group_id]) {
        grouped[a.group_id] = { groupId: a.group_id, label: gl, subjects: [] };
      }
      grouped[a.group_id].subjects.push({ id: a.id, name: subjectLabel(a.subject_id) });
    });
    return Object.values(grouped).sort((a, b) => a.label.localeCompare(b.label));
  }

  if (loading || !profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Cargando...</div>
      </div>
    );
  }

  return (
      <Navbar userName={(effectiveProfile || profile)!.full_name} userRole={(effectiveProfile || profile)!.role}>
      <main className="page-content max-w-6xl animate-fade-in">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Profesores</h1>
            <p className="text-sm text-slate-500 mt-0.5">{visibleTeachers.length} usuario{visibleTeachers.length !== 1 ? "s" : ""} registrado{visibleTeachers.length !== 1 ? "s" : ""}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setShowNew(true)} className="btn-primary text-sm inline-flex items-center gap-1.5">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Nuevo profesor
            </button>
            <button
              onClick={downloadTemplate}
              className="btn-secondary text-sm inline-flex items-center gap-1"
              title="Descargar plantilla CSV"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Plantilla
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="btn-secondary text-sm inline-flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              Cargar CSV
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              onChange={handleCsvFile}
              className="hidden"
            />
            <Link href="/usuarios" className="btn-secondary text-sm">← Volver</Link>
          </div>
        </div>

        {/* CSV error */}
        {csvError && (
          <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
            {csvError}
          </div>
        )}

        {/* Teachers grid */}
        {teachers.length === 0 ? (
          <div className="card p-12 text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary-50 flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <p className="text-slate-500 text-sm">No hay profesores registrados.</p>
            <p className="text-xs text-slate-400 mt-2">Usa <strong>+ Nuevo profesor</strong> o carga un CSV.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleTeachers.map((t) => {
              const grouped = getGroupedAssignments(t.id);
              const totalAssignments = getTeacherAssignments(t.id).length;
              const badge = getRoleBadge(t.role);
              return (
                <div key={t.id} className="glass rounded-2xl overflow-hidden hover:shadow-lg transition-shadow duration-200">
                  {/* Card header with avatar */}
                  <div className="px-5 pt-5 pb-4">
                    <div className="flex items-start gap-3.5">
                      <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${getAvatarColor(t.full_name)} flex items-center justify-center flex-shrink-0 shadow-sm`}>
                        <span className="text-white font-bold text-sm">{getInitials(t.full_name)}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-slate-900 text-sm truncate mb-0.5">{t.full_name}</h3>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${badge.bg} ${badge.text}`}>
                            {badge.label}
                          </span>
                          {totalAssignments > 0 && (
                            <span className="text-[10px] text-slate-400">{totalAssignments} materia{totalAssignments !== 1 ? "s" : ""}</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 truncate">{t.email || "Sin correo"}</p>
                        {t.label && (
                          <p className="text-[11px] text-slate-500 italic truncate">{t.label}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Assignments section */}
                  <div className="px-5 pb-2" style={{ minHeight: "48px" }}>
                    {grouped.length === 0 ? (
                      <p className="text-xs text-slate-300 italic pb-3">Sin materias asignadas</p>
                    ) : (
                      <div className="space-y-2 pb-3">
                        {grouped.map((g) => (
                          <div key={g.groupId}>
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{g.label}</span>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {g.subjects.map((s) => (
                                <span
                                  key={s.id}
                                  className="inline-flex items-center gap-0.5 bg-primary-50/80 text-primary-700 text-[11px] px-2 py-0.5 rounded-lg font-medium"
                                >
                                  {s.name}
                                  <button
                                    onClick={(e) => { e.stopPropagation(); removeAssignment(s.id); }}
                                    className="text-primary-300 hover:text-red-500 ml-0.5 transition-colors"
                                    title="Quitar"
                                  >
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card actions */}
                  <div className="flex border-t" style={{ borderColor: "rgba(0,0,0,0.04)" }}>
                    <button
                      onClick={() => {
                        setAssignTeacher(t);
                        setAssignGroup("");
                        setAssignSubjects([]);
                      }}
                      className="flex-1 py-2.5 text-xs font-semibold text-primary-600 hover:bg-primary-50/50 transition-colors flex items-center justify-center gap-1"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                      </svg>
                      Asignar
                    </button>
                    <div className="w-px" style={{ background: "rgba(0,0,0,0.04)" }} />
                    <button
                      onClick={() => openEditTeacher(t)}
                      className="flex-1 py-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-50/80 transition-colors flex items-center justify-center gap-1"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      Editar
                    </button>
                    <div className="w-px" style={{ background: "rgba(0,0,0,0.04)" }} />
                    <button
                      onClick={() => setDeleteTeacher(t)}
                      className="flex-1 py-2.5 text-xs font-semibold text-red-400 hover:bg-red-50/50 hover:text-red-600 transition-colors flex items-center justify-center gap-1"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      Eliminar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* New teacher modal */}
        {showNew && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="glass rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden !bg-white/95">
              <div className="px-6 py-4 border-b" style={{ borderColor: 'rgba(29,78,158,0.1)', background: 'rgba(29,78,158,0.03)' }}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary-100/80 flex items-center justify-center">
                    <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                    </svg>
                  </div>
                  <h2 className="text-base font-bold text-slate-900">Nuevo profesor</h2>
                </div>
              </div>
              <div className="px-6 py-5 space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Nombre completo *</label>
                  <input
                    type="text" value={newName} onChange={(e) => setNewName(e.target.value)}
                    className="input-field" placeholder="Nombre del profesor" autoFocus
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Correo electronico *</label>
                  <input
                    type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)}
                    className="input-field" placeholder="profesor@ejemplo.com"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Contrasena *</label>
                  <div className="relative">
                    <input
                      type={showPass ? "text" : "password"} value={newPass} onChange={(e) => setNewPass(e.target.value)}
                      className="input-field pr-10" placeholder="Minimo 6 caracteres"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm"
                    >
                      {showPass ? "Ocultar" : "Ver"}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Perfil *</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    className="input-field"
                  >
                    <option value="profesor">Profesor</option>
                    <option value="visor">Visor</option>
                    {isFullAdmin && (
                      <option value="admin">Administrador</option>
                    )}
                    <option value="direccion">Directora</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Etiqueta</label>
                  <input
                    type="text" value={newLabel} onChange={(e) => setNewLabel(e.target.value)}
                    className="input-field" placeholder="Ej: Tecnologías - Sistemas IT"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">Opcional. Descripción breve del área o función.</p>
                </div>
              </div>
              {newError && <p className="text-xs text-red-600 px-6 pb-2">{newError}</p>}
              <div className="px-6 py-4 border-t flex gap-3 justify-end" style={{ borderColor: 'rgba(0,0,0,0.04)', background: 'rgba(0,0,0,0.01)' }}>
                <button onClick={() => setShowNew(false)} className="btn-secondary" disabled={saving}>Cancelar</button>
                <button onClick={handleCreate} className="btn-primary text-sm" disabled={saving}>
                  {saving ? "Creando..." : "Crear profesor"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CSV Bulk Upload Modal */}
        {showBulk && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="glass rounded-2xl shadow-2xl w-full max-w-2xl mx-4 overflow-hidden !bg-white/95 max-h-[80vh] flex flex-col">
              <div className="px-6 py-4 border-b" style={{ borderColor: 'rgba(29,78,158,0.1)', background: 'rgba(29,78,158,0.03)' }}>
                <h2 className="text-base font-bold text-slate-900">Carga masiva de profesores</h2>
                <p className="text-sm text-slate-500">
                  {csvPreview.length} profesor{csvPreview.length !== 1 ? "es" : ""} encontrado{csvPreview.length !== 1 ? "s" : ""} en el archivo
                </p>
              </div>

              {/* Preview table */}
              <div className="overflow-auto flex-1 border-b" style={{ borderColor: 'rgba(0,0,0,0.04)' }}>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 sticky top-0">
                    <tr>
                      <th className="text-left px-3 py-2 text-xs font-medium text-slate-500">#</th>
                      <th className="text-left px-3 py-2 text-xs font-medium text-slate-500">Nombre</th>
                      <th className="text-left px-3 py-2 text-xs font-medium text-slate-500">Correo</th>
                      <th className="text-left px-3 py-2 text-xs font-medium text-slate-500">Contrasena</th>
                      <th className="text-left px-3 py-2 text-xs font-medium text-slate-500">Perfil</th>
                      <th className="text-left px-3 py-2 text-xs font-medium text-slate-500">Etiqueta</th>
                      {bulkResults && (
                        <th className="text-left px-3 py-2 text-xs font-medium text-slate-500">Estado</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {csvPreview.map((row, i) => {
                      const result = bulkResults?.[i];
                      return (
                        <tr key={i} className={result ? (result.ok ? "bg-green-50" : "bg-red-50") : ""}>
                          <td className="px-3 py-2 text-slate-400 text-xs">{i + 1}</td>
                          <td className="px-3 py-2 text-slate-900">{row.full_name}</td>
                          <td className="px-3 py-2 text-slate-600">{row.email}</td>
                          <td className="px-3 py-2 text-slate-400">{"*".repeat(Math.min(row.password.length, 8))}</td>
                          <td className="px-3 py-2 text-slate-600 text-xs">{(() => {
                            const rl: Record<string, string> = { teacher: "Profesor", admin: "Admin", directora_anita: "Directora", viewer: "Observador" };
                            return rl[row.role] || row.role;
                          })()}</td>
                          <td className="px-3 py-2 text-slate-500 text-xs">{row.label || <span className="text-slate-300">—</span>}</td>
                          {bulkResults && (
                            <td className="px-3 py-2 text-xs">
                              {result?.ok ? (
                                <span className="text-green-700 font-medium">Creado</span>
                              ) : (
                                <span className="text-red-600">{result?.error || "Error"}</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Summary after upload */}
              {bulkResults && (
                <div className="px-6 py-3 flex gap-3 text-sm">
                  <span className="text-green-700 font-medium">
                    {bulkResults.filter((r) => r.ok).length} creados
                  </span>
                  {bulkResults.some((r) => !r.ok) && (
                    <span className="text-red-600 font-medium">
                      {bulkResults.filter((r) => !r.ok).length} con error
                    </span>
                  )}
                </div>
              )}

              <div className="px-6 py-4 flex justify-end gap-2" style={{ background: 'rgba(0,0,0,0.01)' }}>
                <button
                  onClick={() => {
                    setShowBulk(false);
                    setCsvPreview([]);
                    setBulkResults(null);
                    setCsvError("");
                  }}
                  className="btn-secondary"
                >
                  {bulkResults ? "Cerrar" : "Cancelar"}
                </button>
                {!bulkResults && (
                  <button
                    onClick={handleBulkUpload}
                    className="btn-primary text-sm"
                    disabled={bulkUploading}
                  >
                    {bulkUploading ? "Creando cuentas..." : `Crear ${csvPreview.length} profesor${csvPreview.length !== 1 ? "es" : ""}`}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}


        {/* Edit teacher modal */}
        {editTeacher && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="glass rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden !bg-white/95">
              <div className="px-6 py-4 border-b" style={{ borderColor: 'rgba(29,78,158,0.1)', background: 'rgba(29,78,158,0.03)' }}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getAvatarColor(editTeacher.full_name)} flex items-center justify-center`}>
                    <span className="text-white font-bold text-sm">{getInitials(editTeacher.full_name)}</span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900">Editar profesor</h2>
                </div>
              </div>
              <div className="px-6 py-5 space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Nombre completo *</label>
                  <input
                    type="text" value={editName} onChange={(e) => setEditName(e.target.value)}
                    className="input-field" autoFocus
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Correo electrónico</label>
                  <input
                    type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Rol</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    className="input-field"
                  >
                    <option value="profesor">Profesor</option>
                    <option value="visor">Visor</option>
                    {isFullAdmin && (
                      <option value="admin">Administrador</option>
                    )}
                    <option value="direccion">Directora</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Etiqueta</label>
                  <input
                    type="text" value={editLabel} onChange={(e) => setEditLabel(e.target.value)}
                    className="input-field" placeholder="Ej: Tecnologías - Sistemas IT"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Nueva contraseña</label>
                  <div className="relative">
                    <input
                      type={editShowPass ? "text" : "password"} value={editPass}
                      onChange={(e) => setEditPass(e.target.value)}
                      className="input-field pr-10" placeholder="Dejar vacío para no cambiar"
                    />
                    <button
                      type="button"
                      onClick={() => setEditShowPass(!editShowPass)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm"
                    >
                      {editShowPass ? "Ocultar" : "Ver"}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">Mínimo 6 caracteres. Solo se actualiza si escribes una nueva.</p>
                </div>
              </div>
              {editError && <p className="text-xs text-red-600 px-6 pb-2">{editError}</p>}
              <div className="px-6 py-4 border-t flex gap-3 justify-end" style={{ borderColor: 'rgba(0,0,0,0.04)', background: 'rgba(0,0,0,0.01)' }}>
                <button onClick={() => setEditTeacher(null)} className="btn-secondary" disabled={editSaving}>Cancelar</button>
                <button onClick={handleEditSave} className="btn-primary text-sm" disabled={editSaving}>
                  {editSaving ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Assignment modal */}
        {assignTeacher && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="glass rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden !bg-white/95">
              <div className="px-6 py-4 border-b" style={{ borderColor: 'rgba(29,78,158,0.1)', background: 'rgba(29,78,158,0.03)' }}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getAvatarColor(assignTeacher.full_name)} flex items-center justify-center`}>
                    <span className="text-white font-bold text-sm">{getInitials(assignTeacher.full_name)}</span>
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Asignar materias</h2>
                    <p className="text-sm text-slate-500">{assignTeacher.full_name}</p>
                  </div>
                </div>
              </div>
              <div className="px-6 py-5 space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">Grupo</label>
                  <select
                    value={assignGroup}
                    onChange={(e) => { setAssignGroup(e.target.value); setAssignSubjects([]); }}
                    className="input-field"
                  >
                    <option value="">Selecciona grupo...</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>{g.grade} {g.letter}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">
                    Materias {assignSubjects.length > 0 && <span className="text-primary-600">({assignSubjects.length} seleccionada{assignSubjects.length !== 1 ? "s" : ""})</span>}
                  </label>
                  {!assignGroup ? (
                    <p className="text-xs text-slate-400 py-2">Selecciona un grupo primero</p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
                      {filteredSubjects.length > 1 && (
                        <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer border-b border-slate-100 mb-1 pb-2">
                          <input
                            type="checkbox"
                            className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                            checked={assignSubjects.length === filteredSubjects.filter((s) => !assignments.some((a) => a.teacher_id === assignTeacher!.id && a.group_id === assignGroup && a.subject_id === s.id)).length && assignSubjects.length > 0}
                            onChange={(e) => {
                              if (e.target.checked) {
                                const available = filteredSubjects.filter((s) => !assignments.some((a) => a.teacher_id === assignTeacher!.id && a.group_id === assignGroup && a.subject_id === s.id)).map((s) => s.id);
                                setAssignSubjects(available);
                              } else {
                                setAssignSubjects([]);
                              }
                            }}
                          />
                          <span className="text-xs font-semibold text-primary-700">Seleccionar todas</span>
                        </label>
                      )}
                      {filteredSubjects.map((s) => {
                        const alreadyAssigned = assignments.some(
                          (a) => a.teacher_id === assignTeacher!.id && a.group_id === assignGroup && a.subject_id === s.id
                        );
                        return (
                          <label key={s.id} className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer ${alreadyAssigned ? "opacity-40" : "hover:bg-slate-50"}`}>
                            <input
                              type="checkbox"
                              className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                              disabled={alreadyAssigned}
                              checked={alreadyAssigned || assignSubjects.includes(s.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setAssignSubjects((prev) => [...prev, s.id]);
                                } else {
                                  setAssignSubjects((prev) => prev.filter((id) => id !== s.id));
                                }
                              }}
                            />
                            <span className={`text-xs ${alreadyAssigned ? "text-slate-400 line-through" : "text-slate-700"}`}>
                              {s.name} {alreadyAssigned ? "(ya asignada)" : ""}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
              <div className="px-6 py-4 border-t flex gap-3 justify-end" style={{ borderColor: 'rgba(0,0,0,0.04)', background: 'rgba(0,0,0,0.01)' }}>
                <button onClick={() => setAssignTeacher(null)} className="btn-secondary">Cerrar</button>
                <button
                  onClick={handleAddAssignment}
                  className="btn-primary text-sm"
                  disabled={!assignGroup || assignSubjects.length === 0}
                >
                  {assignSubjects.length > 1 ? `Asignar ${assignSubjects.length} materias` : "Asignar"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete confirmation */}
        {deleteTeacher && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="glass rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden !bg-white/95">
              <div className="px-6 py-4 border-b" style={{ borderColor: 'rgba(239,68,68,0.1)', background: 'rgba(239,68,68,0.03)' }}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-red-100/80 flex items-center justify-center">
                    <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.072 16.5c-.77.833.192 2.5 1.732 2.5z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Eliminar profesor</h2>
                    <p className="text-sm text-slate-500">{deleteTeacher.full_name}</p>
                  </div>
                </div>
              </div>
              <div className="px-6 py-4">
                <p className="text-sm text-slate-600">
                  Se eliminará su cuenta, perfil y todas sus asignaciones. Esta acción no se puede deshacer.
                </p>
              </div>
              <div className="px-6 py-4 border-t flex gap-3 justify-end" style={{ borderColor: 'rgba(0,0,0,0.04)', background: 'rgba(0,0,0,0.01)' }}>
                <button onClick={() => setDeleteTeacher(null)} className="btn-secondary">Cancelar</button>
                <button
                  onClick={handleDelete}
                  className="bg-red-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-red-700 transition-colors shadow-sm"
                >
                  Sí, eliminar
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </Navbar>
  );
}
