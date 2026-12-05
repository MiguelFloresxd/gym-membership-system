const { diasEntre } = require('./fechas');

const ESTADOS = ['vigente', 'por-vencer', 'vencida', 'congelada'];

/**
 * El estado de una membresía NO se guarda en la base: se calcula con la
 * fecha de hoy. Si se guardara, habría que actualizarlo todas las noches,
 * y un día que el proceso fallara la base diría algo falso.
 *
 * El orden de las preguntas importa:
 *   1. Congelada gana sobre todo (aunque ya haya pasado la fecha de fin).
 *   2. Vencida si hoy es posterior al último día.
 *   3. Por vencer si quedan diasAviso días o menos.
 *   4. Si no, vigente.
 *
 * Es la ÚNICA función que decide el estado. El listado, el check-in y los
 * reportes la van a usar, y por eso nunca pueden contradecirse.
 *
 * diasAviso llega como parámetro: lo decide el administrador en
 * Configuración (tabla configuracion). La función no lee la base; quien la
 * llama le pasa el valor, y así se puede probar con cualquier número.
 */
function calcularEstado({ fechaFin, congeladaDesde }, hoy, diasAviso) {
  if (congeladaDesde) return 'congelada';

  const diasRestantes = diasEntre(hoy, fechaFin);
  if (diasRestantes < 0) return 'vencida';
  if (diasRestantes <= diasAviso) return 'por-vencer';
  return 'vigente';
}

module.exports = { calcularEstado, ESTADOS };
