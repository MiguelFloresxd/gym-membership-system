/**
 * Cómo se muestra un plan en pantalla. Lo usan el catálogo y la portada:
 * si el formato cambia, cambia en un solo lugar.
 */

/** 80 -> "S/ 80"   ·   85.5 -> "S/ 85.50" */
export function precioSoles(monto: number): string {
  return `S/ ${Number.isInteger(monto) ? monto : monto.toFixed(2)}`;
}

/** 1 -> "1 mes"   ·   3 -> "3 meses" */
export function duracion(meses: number): string {
  return meses === 1 ? '1 mes' : `${meses} meses`;
}

/** Texto del horario; null significa que no hay restricción. */
export function horarioTexto(plan: { horarioInicio: string | null; horarioFin: string | null }): string {
  const { horarioInicio: ini, horarioFin: fin } = plan;
  if (ini && fin) return `${ini} a ${fin}`;
  if (ini) return `desde las ${ini}`;
  if (fin) return `hasta las ${fin}`;
  return 'Todo el día';
}
