/**
 * Fechas SIN hora ("2026-10-12"), como las devuelve la API de membresías.
 * No se usa new Date("2026-10-12"): el navegador la toma como medianoche
 * en UTC y, en Perú (UTC-5), la mostraría como el 11 de octubre.
 */

/** "2026-10-12" -> "12/10/2026" */
export function fechaCorta(fecha: string): string {
  const [anio, mes, dia] = fecha.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

/** Hoy en el reloj de esta computadora, como "YYYY-MM-DD" (lo que usa <input type="date">). */
export function hoy(): string {
  const ahora = new Date();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${ahora.getFullYear()}-${mes}-${dia}`;
}

/**
 * "2026-11-04" + 1 -> "2026-11-05"   ·   "2026-03-01" - 1 -> "2026-02-28".
 * Se cuenta en UTC a propósito: así la medianoche no cae en otro día por
 * la zona horaria. Lo usan los atajos de fecha de los reportes.
 */
export function sumarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const d = new Date(Date.UTC(anio, mes - 1, dia + dias));
  return d.toISOString().slice(0, 10);
}
