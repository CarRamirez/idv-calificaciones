import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import { getEffectiveProfile } from "@/lib/impersonation";
import Navbar from "@/components/Navbar";
import Link from "next/link";
import ProfileContactInfo from "@/components/ProfileContactInfo";
import ImpersonateButton from "@/components/ImpersonateButton";
import ProfileSelfEdit from "@/components/ProfileSelfEdit";
import ProfileAvatarSection from "@/components/ProfileAvatarSection";

export default async function PerfilPage({ params }: { params: { id: string } }) {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: myProfile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();
  if (!myProfile) redirect("/login");

  const { effectiveProfile: myEffective } = await getEffectiveProfile(user.id, myProfile);

  // Fetch target profile
  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, full_name, email, role, label, created_at, avatar_url")
    .eq("id", params.id)
    .single();

  if (!profile) redirect("/dashboard");

  // Fetch role display name
  const { data: roleInfo } = await admin
    .from("roles")
    .select("display_name")
    .eq("name", profile.role)  // target profile role for display
    .single();

  const roleLabel = roleInfo?.display_name || (
    ["superadmin", "admin"].includes(profile.role) ? "Administrador" :
    profile.role === "profesor" ? "Profesor" : profile.role === "visor" ? "Visor" :
    profile.role === "visor" ? "Visor" : profile.role
  );

  // Determine permissions
  const isStudent = false; // Profiles are never students in this system
  // Can edit: admin, own profile, or has admin_profesores
  let canEditContact = false;
  if (["superadmin", "admin"].includes(myProfile.role) || user.id === params.id) {
    canEditContact = true;
  } else {
    const { data: callerRole } = await admin
      .from("roles")
      .select("permissions")
      .eq("name", myProfile.role)
      .single();
    if (callerRole?.permissions?.includes("profesores") || callerRole?.permissions?.includes("*")) {
      canEditContact = true;
    }
  }
  // Don't allow non-admins to edit admin contact
  if (canEditContact && myProfile.role !== "admin" && ["superadmin", "admin"].includes(profile.role)) {
    canEditContact = false;
  }

  // Admin can impersonate other users (not themselves)
  const isOwnProfile = user.id === params.id;
  let canImpersonate = false;
  if (user.id !== params.id) {
    if (["superadmin", "admin"].includes(myProfile.role)) {
      canImpersonate = true;
    } else {
      // Check if user has suplantacion permission via overrides
      const { data: suplOverride } = await admin
        .from("permisos_rol")
        .select("habilitado")
        .eq("rol", myProfile.role)
        .eq("modulo", "suplantacion")
        .single();
      canImpersonate = suplOverride?.habilitado === true;
    }
  }

  // Fetch teacher assignments
  const { data: assignments } = await admin
    .from("teacher_assignments")
    .select("id, subjects ( id, name, short_name ), groups ( id, grade, letter )")
    .eq("teacher_id", params.id);

  // Group assignments by group
  const byGroup: Record<string, { group: any; subjects: any[] }> = {};
  (assignments || []).forEach((a: any) => {
    const gId = a.groups.id;
    if (!byGroup[gId]) {
      byGroup[gId] = { group: a.groups, subjects: [] };
    }
    byGroup[gId].subjects.push(a.subjects);
  });

  // Student count per group
  const groupIds = Object.keys(byGroup);
  const studentCounts: Record<string, number> = {};
  if (groupIds.length > 0) {
    const { data: students } = await admin
      .from("students")
      .select("id, group_id")
      .in("group_id", groupIds)
      .eq("status", "activo");
    (students || []).forEach((s: any) => {
      studentCounts[s.group_id] = (studentCounts[s.group_id] || 0) + 1;
    });
  }

  const GRADE_COLORS: Record<number, { header: string; border: string; badge: string }> = {
    1: { header: "bg-blue-600", border: "border-blue-200", badge: "bg-blue-100 text-blue-700" },
    2: { header: "bg-emerald-600", border: "border-emerald-200", badge: "bg-emerald-100 text-emerald-700" },
    3: { header: "bg-purple-600", border: "border-purple-200", badge: "bg-purple-100 text-purple-700" },
  };

  const createdAt = new Date(profile.created_at).toLocaleDateString("es-MX", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "America/Mexico_City",
  });

  return (
      <Navbar userName={myEffective.full_name} userRole={myEffective.role}>

      <main className="page-content max-w-4xl animate-fade-in">
        {/* Back */}
        <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-primary-600 mb-4">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Regresar
        </Link>

        {/* Profile card */}
        <div className="card p-6 mb-6">
          <div className="flex items-start gap-4">
            {profile.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatar_url} alt="" className="w-14 h-14 rounded-full object-cover flex-shrink-0 border-2 border-slate-200" />
            ) : (
              <div className="w-14 h-14 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xl font-bold flex-shrink-0">
                {profile.full_name.charAt(0)}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-extrabold text-slate-900">{profile.full_name}</h1>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  ["superadmin", "admin"].includes(profile.role) ? "bg-purple-100 text-purple-700" :
                  profile.role === "profesor" ? "bg-teal-100 text-teal-700" : profile.role === "visor" ? "bg-sky-100 text-sky-700" :
                  "bg-amber-100 text-amber-700"
                }`}>
                  {roleLabel}
                </span>
                {profile.label && (
                  <span className="text-xs text-slate-400">{profile.label}</span>
                )}
              </div>
              <div className="mt-3 space-y-1">
                <p className="text-sm text-slate-500 flex items-center gap-2">
                  <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
                  </svg>
                  {profile.email}
                </p>
                <p className="text-xs text-slate-400">Registrado el {createdAt}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Self-edit section — own profile */}
        <ProfileSelfEdit
          profileId={profile.id}
          initialName={profile.full_name}
          initialEmail={profile.email}
          initialLabel={profile.label || ""}
          isOwnProfile={isOwnProfile}
        />

        {/* Avatar upload — own profile or admin */}
        {(isOwnProfile || ["superadmin", "admin"].includes(myProfile.role)) && (
          <ProfileAvatarSection
            profileId={profile.id}
            currentUrl={profile.avatar_url}
          />
        )}

        {/* Impersonate button — admin only */}
        {canImpersonate && (
          <div className="mb-4">
            <ImpersonateButton
              targetId={profile.id}
              targetName={profile.full_name}
              targetRole={roleLabel}
            />
          </div>
        )}

        {/* Contact info */}
        <ProfileContactInfo
          profileId={profile.id}
          isStudent={isStudent}
          canEdit={canEditContact}
        />

        {/* Assignments */}
        {Object.keys(byGroup).length > 0 ? (
          <div>
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
              Asignaturas asignadas
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {Object.entries(byGroup)
                .sort(([, a], [, b]) =>
                  a.group.grade - b.group.grade || a.group.letter.localeCompare(b.group.letter)
                )
                .map(([gId, { group, subjects }]) => {
                  const count = studentCounts[gId] || 0;
                  const colors = GRADE_COLORS[group.grade as number] || GRADE_COLORS[1];
                  return (
                    <div key={gId} className={`card overflow-hidden border ${colors.border}`}>
                      <div className={`${colors.header} px-4 py-2.5 flex items-center justify-between`}>
                        <p className="text-base font-bold text-white">
                          {group.grade}&#176; {group.letter}
                        </p>
                        <p className="text-xs text-white/70">{count} alumnos</p>
                      </div>
                      <div className="px-4 py-3 space-y-1.5">
                        {subjects.map((s: any) => (
                          <div key={s.id} className="flex items-center justify-between text-sm">
                            <span className="text-slate-700">{s.name}</span>
                            <span className="text-xs text-slate-400 font-mono">{s.short_name}</span>
                          </div>
                        ))}
                      </div>
                      <div className="px-4 py-2.5 border-t border-slate-100 flex flex-wrap gap-2">
                        <Link
                          href={`/lista/${gId}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-primary-600 transition-colors"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                          </svg>
                          Lista
                        </Link>
                        <Link
                          href={`/concentrado/${gId}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-primary-600 transition-colors"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                          Concentrado
                        </Link>
                        <Link
                          href={`/boleta/grupo/${gId}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-primary-600 transition-colors"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                          </svg>
                          Boletas
                        </Link>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        ) : (
          <div className="card p-8 text-center text-slate-400 text-sm">
            Este usuario no tiene asignaturas asignadas.
          </div>
        )}
      </main>
    </Navbar>
  );
}
