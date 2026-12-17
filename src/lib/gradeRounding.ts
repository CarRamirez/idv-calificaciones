/**
 * Redondeo escolar de calificaciones.
 *
 * Reglas:
 * - Si la calificación es < 6, se trunca (piso): 5.99 → 5
 * - Si la calificación es ≥ 6:
 *   - Si el decimal es ≥ 0.5, se redondea al entero siguiente: 7.5 → 8
 *   - Si el decimal es < 0.5, se redondea al entero anterior: 7.4 → 7
 *
 * @param score - La calificación numérica (puede ser null)
 * @returns El entero redondeado según las reglas, o null
 */
export function roundGrade(score: number | null): number | null {
  if (score === null || score === undefined) return null;
  if (score < 6) return Math.floor(score);
  return Math.round(score);
}

/**
 * Redondeo escolar a un decimal (para promedios generales).
 * Aplica la misma lógica: < 6 se trunca a un decimal, ≥ 6 se redondea normalmente.
 *
 * @param score - La calificación numérica (puede ser null)
 * @returns El número redondeado a 1 decimal, o null
 */
export function roundGradeDecimal(score: number | null): number | null {
  if (score === null || score === undefined) return null;
  if (score < 6) return Math.floor(score * 10) / 10;
  return Math.round(score * 10) / 10;
}
