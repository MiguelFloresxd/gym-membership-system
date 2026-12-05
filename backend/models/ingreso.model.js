const db = require('../db');

function aRespuesta(fila) {
  if (!fila) return null;
  return {
    id: fila.id,
    socioId: fila.socio_id,
    membresiaId: fila.membresia_id,
    resultado: fila.resultado,
    estadoMembresia: fila.estado_membresia,
    motivo: fila.motivo,
    momento: db.aFechaTexto(fila.momento),
  };
}

const IngresoModel = {
  // "Hace menos de N minutos" se calcula aquí, en UTC y como texto
  // "YYYY-MM-DD HH:MM:SS", el mismo formato en que se guarda la columna
  // momento. Así la comparación funciona igual en cualquier motor.
  async ultimoPermitidoDesde(socioId, minutos) {
    const desde = new Date(Date.now() - minutos * 60000).toISOString().slice(0, 19).replace('T', ' ');
    return aRespuesta(
      await db.unaFila(
        `SELECT * FROM ingresos
         WHERE socio_id = ? AND resultado = 'permitido' AND momento > ?
         ORDER BY momento DESC
         LIMIT 1`,
        [socioId, desde]
      )
    );
  },

  async crear({ socioId, membresiaId, resultado, estadoMembresia, motivo, usuarioId }) {
    const fila = await db.unaFila(
      `INSERT INTO ingresos (socio_id, membresia_id, resultado, estado_membresia, motivo, usuario_id)
       VALUES (?, ?, ?, ?, ?, ?)
       RETURNING *`,
      [socioId, membresiaId, resultado, estadoMembresia, motivo, usuarioId]
    );
    return aRespuesta(fila);
  },

  // Cuántas veces entró (solo permitidos) desde un momento UTC "YYYY-MM-DD HH:MM:SS".
  async contarPermitidosDesde(socioId, desdeUtc) {
    const fila = await db.unaFila(
      `SELECT COUNT(*) AS total FROM ingresos
       WHERE socio_id = ? AND resultado = 'permitido' AND momento >= ?`,
      [socioId, desdeUtc]
    );
    return db.aNumero(fila.total);
  },

  // Los últimos N intentos de un socio, permitidos y denegados.
  async listarPorSocio(socioId, limite = 30) {
    const filas = await db.consultar(
      'SELECT * FROM ingresos WHERE socio_id = ? ORDER BY momento DESC, id DESC LIMIT ?',
      [socioId, limite]
    );
    return filas.map(aRespuesta);
  },
};

module.exports = IngresoModel;
