/**
 * Elige el motor de base de datos y expone una única forma de consultar.
 * Los modelos importan SOLO este archivo: no saben cuál de los dos está
 * funcionando, y por eso el mismo SQL sirve para ambos.
 *
 * El motor se elige en .env con DB_MOTOR=sqlite o DB_MOTOR=postgres.
 */
const motor = (process.env.DB_MOTOR || 'sqlite').trim().toLowerCase();
 
if (motor !== 'sqlite' && motor !== 'postgres') {
  throw new Error(`DB_MOTOR debe ser "sqlite" o "postgres", pero vale "${motor}"`);
}
 
const adaptador = motor === 'postgres' ? require('./postgres') : require('./sqlite');
 
/** Devuelve la primera fila, o undefined si la consulta no trajo ninguna. */
async function unaFila(sql, parametros = []) {
  const filas = await adaptador.consultar(sql, parametros);
  return filas[0];
}
 
// ---------------------------------------------------------------------
// Normalizadores: los dos motores devuelven los mismos datos con tipos
// distintos. Estas funciones los dejan iguales para que la API responda
// exactamente lo mismo con cualquiera de los dos, y el frontend no note
// el cambio.
// ---------------------------------------------------------------------
 
/** SQLite guarda 0/1; PostgreSQL devuelve true/false. */
function aBooleano(valor) {
  return valor === true || valor === 1;
}
 
/** NUMERIC de PostgreSQL llega como texto ("80.00"), REAL de SQLite como número. */
function aNumero(valor) {
  return valor === null || valor === undefined ? null : Number(valor);
}
 
/** TIME de PostgreSQL llega como "06:00:00"; en SQLite se guardó "06:00". */
function aHora(valor) {
  return valor === null || valor === undefined ? null : String(valor).slice(0, 5);
}

/**
* DATE (fecha sin hora): se devuelve siempre como "2026-10-12". En SQLite
* ya se guarda así; en PostgreSQL, postgres.js le pide a pg que la entregue
* como texto en lugar de un objeto Date.
*/
function aFecha(valor) {
 return valor === null || valor === undefined ? null :
String(valor).slice(0, 10);
}

/**
 * TIMESTAMP de PostgreSQL llega como objeto Date; en SQLite es el texto
 * "2026-09-21 16:23:17". Se devuelve siempre ese texto, en UTC.
 */
function aFechaTexto(valor) {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return valor.toISOString().slice(0, 19).replace('T', ' ');
  // PostgreSQL entrega hasta microsegundos ("...16:23:17.482913"): se cortan.
  return String(valor).slice(0, 19);
}
 
module.exports = {
  motor,
  consultar: adaptador.consultar,
  unaFila,
  inicializar: adaptador.inicializar,
  cerrar: adaptador.cerrar,
  AHORA: adaptador.AHORA,
  CONTIENE: adaptador.CONTIENE,
  aBooleano,
  aNumero,
  aBooleano,
  aHora,
  aFecha,
  aFechaTexto,
};
