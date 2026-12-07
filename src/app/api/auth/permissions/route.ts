import { NextResponse } from "next/server";
import { createServerSupabaseClient as createClient } from "@/lib/supabase/server";
import { permisosParaRol, type Cambios, PERFILES } from "@/lib/roles";
import { getEffectiveProfile } from "@/lib/impersonation";

/**
 * GET /api/auth/permissions
 * Returns the effective permissions array for the current user.
 * When impersonating, returns permissions for the impersonated role.
 */
export async function GET() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ permissions: [] });
  }

  // Get user's real profile
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  if (!profile) {
    return NextResponse.json({ permissions: [] });
  }

  // Use effective (possibly impersonated) profile's role
  const { effectiveProfile } = await getEffectiveProfile(user.id, profile);
  const rol = effectiveProfile.role as string;

  // Superadmin gets everything
  if (rol === "superadmin") {
    return NextResponse.json({ permissions: ["*"] });
  }

  // Fetch overrides from permisos_rol
  const { data: overrides } = await supabase
    .from("permisos_rol")
    .select("rol, modulo, habilitado")
    .in("rol", PERFILES as unknown as string[]);

  // Build cambios map
  const cambios: Cambios = {};
  for (const o of overrides || []) {
    cambios[`${o.rol}:${o.modulo}`] = o.habilitado;
  }

  // Calculate effective permissions for this role
  const permissions = permisosParaRol(rol, cambios);

  return NextResponse.json({ permissions });
}
