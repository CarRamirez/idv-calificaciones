import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Given the real authenticated user's profile, returns the effective profile
 * (which may be the impersonated user's profile if a user with permission is impersonating).
 *
 * Returns { effectiveProfile, isImpersonating, realProfile }
 */
export async function getEffectiveProfile(
  realUserId: string,
  realProfile: { full_name: string; role: string }
) {
  const cookieStore = cookies();
  const impersonateAs = cookieStore.get("impersonate_as")?.value;
  const impersonateAdminId = cookieStore.get("impersonate_admin_id")?.value;

  // Check if user can impersonate: superadmin/admin always, others need permission
  let canImpersonate = ["superadmin", "admin"].includes(realProfile.role);
  if (!canImpersonate && impersonateAs && impersonateAdminId === realUserId) {
    const adminClient = createAdminClient();
    const { data: suplOverride } = await adminClient
      .from("permisos_rol")
      .select("habilitado")
      .eq("rol", realProfile.role)
      .eq("modulo", "suplantacion")
      .single();
    canImpersonate = suplOverride?.habilitado === true;
  }

  if (impersonateAs && impersonateAdminId === realUserId && canImpersonate) {
    const admin = createAdminClient();
    const { data: targetProfile } = await admin
      .from("profiles")
      .select("full_name, role")
      .eq("id", impersonateAs)
      .single();

    if (targetProfile) {
      return {
        effectiveProfile: targetProfile,
        isImpersonating: true,
        realProfile,
        impersonatedUserId: impersonateAs,
      };
    }
  }

  return {
    effectiveProfile: realProfile,
    isImpersonating: false,
    realProfile,
    impersonatedUserId: null,
  };
}
