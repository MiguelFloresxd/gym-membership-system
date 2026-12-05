const db = require('../db');

// Los cuatro ejercicios que sabe contar la estación (la misma lista que el
// CHECK de series_ejercicio y que el frontend).
const EJERCICIOS = ['sentadilla', 'curl', 'press', 'jumping'];

const SesionEjercicioModel = {
  // Guarda la sesión y TODAS sus series en una sola sentencia: el INSERT de
  // la sesión devuelve su id (RETURNING) y el segundo INSERT lo usa. Si una
  // serie no pasa un CHECK, no queda una sesión sin series.
  async crear({ socioId, usuarioId, series }) {
    const segundos = series.reduce((total, s) => total + s.segundos, 0);
    const valores = series.map(() => '(?::int, ?::text, ?::int, ?::int, ?::int)').join(', ');
    const parametros = series.flatMap((s, i) => [i + 1, s.ejercicio, s.repeticiones, s.correctas, s.segundos]);

    const fila = await db.unaFila(
      `WITH sesion AS (
         INSERT INTO sesiones_ejercicio (socio_id, usuario_id, segundos) VALUES (?, ?, ?) RETURNING id, creado_en
       ), guardadas AS (
         INSERT INTO series_ejercicio (sesion_id, orden, ejercicio, repeticiones, correctas, segundos)
         SELECT sesion.id, v.orden, v.ejercicio, v.repeticiones, v.correctas, v.segundos
         FROM sesion, (VALUES ${valores}) AS v(orden, ejercicio, repeticiones, correctas, segundos)
         RETURNING 1
       )
       SELECT id, creado_en, (SELECT COUNT(*) FROM guardadas) AS series FROM sesion`,
      [socioId, usuarioId, segundos, ...parametros]
    );

    return { id: fila.id, creadoEn: db.aFechaTexto(fila.creado_en), series: db.aNumero(fila.series), segundos };
  },

  // Las últimas sesiones del socio con sus series (para la ficha).
  async ultimasDeSocio(socioId, limite = 5) {
    const sesiones = await db.consultar(
      `SELECT id, segundos, creado_en FROM sesiones_ejercicio
       WHERE socio_id = ? ORDER BY creado_en DESC, id DESC LIMIT ?`,
      [socioId, limite]
    );
    if (sesiones.length === 0) return [];

    const series = await db.consultar(
      `SELECT sesion_id, orden, ejercicio, repeticiones, correctas, segundos FROM series_ejercicio
       WHERE sesion_id = ANY(?) ORDER BY sesion_id, orden`,
      [sesiones.map((s) => s.id)]
    );

    return sesiones.map((s) => ({
      id: s.id,
      segundos: db.aNumero(s.segundos),
      creadoEn: db.aFechaTexto(s.creado_en),
      series: series
        .filter((x) => x.sesion_id === s.id)
        .map((x) => ({
          ejercicio: x.ejercicio,
          repeticiones: db.aNumero(x.repeticiones),
          correctas: db.aNumero(x.correctas),
          segundos: db.aNumero(x.segundos),
        })),
    }));
  },
};

module.exports = { SesionEjercicioModel, EJERCICIOS };
