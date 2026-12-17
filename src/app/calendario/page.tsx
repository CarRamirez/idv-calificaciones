import { createServerSupabaseClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getEffectiveProfile } from "@/lib/impersonation";
import Navbar from "@/components/Navbar";
import CalendarioCliente from "./CalendarioCliente";

export const metadata = { title: "Calendario escolar" };

export default async function CalendarioPage() {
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

  const isAdmin = ["superadmin", "admin", "direccion", "secretaria"].includes(effectiveProfile.role);

  const { data: eventos } = await supabase
    .from("calendario_escolar")
    .select("*")
    .order("fecha_inicio");

  return (
    <Navbar userName={effectiveProfile.full_name} userRole={effectiveProfile.role}>
      <main className="page-content animate-fade-in">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Calendario escolar</h1>
          <p className="text-sm text-slate-500 mt-1">
            Consejos técnicos, días sin clases, registro de calificaciones y vacaciones del ciclo.
          </p>
        </div>
        <CalendarioCliente isAdmin={isAdmin} initialEvents={eventos || []} />
      </main>
    </Navbar>
  );
}
