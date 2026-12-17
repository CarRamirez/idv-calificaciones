-- ============================================================
-- Fix RLS policies for new role system
-- Roles: superadmin, admin, direccion, profesor, secretaria, visor
-- ============================================================

-- Helper function: returns true for admin-level roles
CREATE OR REPLACE FUNCTION is_admin_role()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT get_user_role() IN ('superadmin', 'admin', 'direccion');
$$;

-- ── evaluation_periods ──
DROP POLICY IF EXISTS "Admin escribe todo" ON evaluation_periods;
CREATE POLICY "Admin roles write" ON evaluation_periods
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- ── school_years ──
DROP POLICY IF EXISTS "Admin escribe todo" ON school_years;
DROP POLICY IF EXISTS "Admin manages school_years" ON school_years;
CREATE POLICY "Admin roles write" ON school_years
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- ── groups ──
DROP POLICY IF EXISTS "Admin escribe todo" ON groups;
DROP POLICY IF EXISTS "Admin manages groups" ON groups;
CREATE POLICY "Admin roles write" ON groups
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- ── students ──
DROP POLICY IF EXISTS "Admin escribe todo" ON students;
DROP POLICY IF EXISTS "Admin manages students" ON students;
CREATE POLICY "Admin roles write" ON students
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- ── subjects ──
DROP POLICY IF EXISTS "Admin escribe todo" ON subjects;
DROP POLICY IF EXISTS "Admin manages subjects" ON subjects;
CREATE POLICY "Admin roles write" ON subjects
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- ── teacher_assignments ──
DROP POLICY IF EXISTS "Admin escribe todo" ON teacher_assignments;
DROP POLICY IF EXISTS "Admin manages assignments" ON teacher_assignments;
CREATE POLICY "Admin roles write" ON teacher_assignments
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- ── profiles ──
DROP POLICY IF EXISTS "Admin escribe todo" ON profiles;
CREATE POLICY "Admin roles write" ON profiles
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- ── permisos_rol ──
DROP POLICY IF EXISTS "admin_write_permisos" ON permisos_rol;
CREATE POLICY "Admin roles write" ON permisos_rol
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- ── roles table ──
DROP POLICY IF EXISTS "Admin gestiona roles" ON roles;
CREATE POLICY "Admin roles write" ON roles
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- ── grades: fix old role references ──
DROP POLICY IF EXISTS "Admin manages all grades" ON grades;
DROP POLICY IF EXISTS "Actualizar calificaciones" ON grades;

-- Admin roles can do everything with grades
CREATE POLICY "Admin roles manage grades" ON grades
  FOR ALL USING (is_admin_role()) WITH CHECK (is_admin_role());

-- Professors can update grades for their assignments
CREATE POLICY "Profesor updates own grades" ON grades
  FOR UPDATE USING (
    get_user_role() = 'profesor'
    AND teacher_has_assignment(
      (SELECT students.group_id FROM students WHERE students.id = grades.student_id),
      subject_id
    )
  );

-- Professors can insert grades for their assignments
CREATE POLICY "Profesor inserts own grades" ON grades
  FOR INSERT WITH CHECK (
    get_user_role() = 'profesor'
    AND teacher_has_assignment(
      (SELECT students.group_id FROM students WHERE students.id = grades.student_id),
      subject_id
    )
  );

