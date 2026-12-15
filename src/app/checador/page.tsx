import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getEffectiveProfile } from "@/lib/impersonation";
import { redirect } from "next/navigation";
import Navbar from "@/components/Navbar";
import ChecadorEmpleados from "./ChecadorEmpleados";

export default async function ChecadorPage() {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name, role").eq("id", user.id).single();
  if (!profile) redirect("/login");
  const { effectiveProfile } = await getEffectiveProfile(user.id, profile);
  if (!["superadmin", "admin", "direccion"].includes(effectiveProfile.role)) redirect("/dashboard");

  return (
    <Navbar userName={effectiveProfile.full_name} userRole={effectiveProfile.role}>
      <ChecadorEmpleados profile={effectiveProfile} />
    </Navbar>
  );
}
