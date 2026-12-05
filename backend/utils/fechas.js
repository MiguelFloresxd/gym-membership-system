// Fechas SIN hora, siempre como texto "YYYY-MM-DD".
// Una membresía empieza un día y termina otro: la hora no importa, y
// trabajar con texto evita los corrimientos de zona horaria que aparecen
// cuando se usa un objeto Date a medianoche.

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

// "2026-10-12" -> Date en UTC. Solo se usa por dentro, para hacer cuentas.
function aDate(texto) {
  const [anio, mes, dia] = texto.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia));
}

// Date en UTC -> "2026-10-12"
function aTexto(fecha) {
  return fecha.toISOString().slice(0, 10);
}

/** La fecha de hoy en el reloj del servidor (la PC del gimnasio). */
function hoy() {
  const ahora = new Date();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${ahora.getFullYear()}-${mes}-${dia}`;
}

/** La hora actual del servidor como "HH:MM" (formato de horario_inicio / horario_fin). */
function horaActual() {
  const ahora = new Date();
  return `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
}

/** true si el texto es una fecha real: "2026-02-30" tiene el formato, pero no existe. */
function esFechaValida(texto) {
  return typeof texto === 'string' && FORMATO_FECHA.test(texto) && aTexto(aDate(texto)) === texto;
}

function sumarDias(texto, dias) {
  const fecha = aDate(texto);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return aTexto(fecha);
}

// Si el mes de llegada es más corto, se queda en su último día:
// 31 de enero + 1 mes = 28 de febrero (no 3 de marzo).
function sumarMeses(texto, meses) {
  const [anio, mes, dia] = texto.split('-').map(Number);
  const ultimoDiaDelMes = new Date(Date.UTC(anio, mes - 1 + meses + 1, 0)).getUTCDate();
  return aTexto(new Date(Date.UTC(anio, mes - 1 + meses, Math.min(dia, ultimoDiaDelMes))));
}

/** Días de "desde" a "hasta". Negativo si "hasta" es anterior. */
function diasEntre(desde, hasta) {
  return Math.round((aDate(hasta) - aDate(desde)) / 86400000);
}

/**
 * Último día de una membresía de N meses. Termina el día ANTERIOR al
 * mismo día del mes siguiente: 1 mes desde el 1 de octubre llega hasta
 * el 31 de octubre, y desde el 15 de octubre hasta el 14 de noviembre.
 */
function calcularFin(inicio, meses) {
  return sumarDias(sumarMeses(inicio, meses), -1);
}

// ---------------------------------------------------------------------
// Fechas CON hora (reportes de asistencia).
// La columna ingresos.momento guarda el instante en UTC. Quien pide un
// reporte piensa en su día local: "los ingresos del 4 de noviembre" en
// Perú van de las 05:00 UTC del 4 a las 05:00 UTC del 5. Estas dos
// funciones hacen esa traducción, en un solo lugar.
// ---------------------------------------------------------------------

/**
 * "2026-11-04" -> "2026-11-04 05:00:00": la medianoche LOCAL de ese día,
 * escrita en UTC y con el mismo formato que la columna momento.
 */
function inicioDelDiaUtc(fecha) {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const medianocheLocal = new Date(anio, mes - 1, dia); // sin Date.UTC: hora local
  return medianocheLocal.toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * "2026-11-04 23:42:10" (UTC) -> { fecha: "2026-11-04", hora: "18:42", horaNumero: 18,
 * diaSemana: 3 } en hora LOCAL. diaSemana: 1 = lunes ... 7 = domingo.
 */
function aMomentoLocal(momentoUtc) {
  const d = new Date(`${momentoUtc.replace(' ', 'T')}Z`); // la Z dice "esto es UTC"
  const dosCifras = (n) => String(n).padStart(2, '0');
  return {
    fecha: `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`,
    hora: `${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}`,
    horaNumero: d.getHours(),
    diaSemana: d.getDay() === 0 ? 7 : d.getDay(), // getDay() empieza en domingo = 0
  };
}

module.exports = {
  hoy,
  horaActual,
  esFechaValida,
  sumarDias,
  sumarMeses,
  diasEntre,
  calcularFin,
  inicioDelDiaUtc,
  aMomentoLocal,
};
