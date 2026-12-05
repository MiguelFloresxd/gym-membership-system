const db = require('../db');

function aRespuesta(fila) {
  if (!fila) return null;
  return {
    id: fila.id,
    membresiaId: fila.membresia_id,
    monto: db.aNumero(fila.monto),
    metodo: fila.metodo,
    fechaPago: db.aFecha(fila.fecha_pago),
    creadoEn: db.aFechaTexto(fila.creado_en),
  };
}

const PagoModel = {
  // Los más recientes primero.
  async listarPorMembresia(membresiaId) {
    const filas = await db.consultar(
      'SELECT * FROM pagos WHERE membresia_id = ? ORDER BY fecha_pago DESC, id DESC',
      [membresiaId]
    );
    return filas.map(aRespuesta);
  },

  async buscarPorId(id) {
    return aRespuesta(await db.unaFila('SELECT * FROM pagos WHERE id = ?', [id]));
  },

  async crear({ membresiaId, monto, metodo, fechaPago }) {
    const fila = await db.unaFila(
      `INSERT INTO pagos (membresia_id, monto, metodo, fecha_pago)
       VALUES (?, ?, ?, ?)
       RETURNING *`,
      [membresiaId, monto, metodo, fechaPago]
    );
    return aRespuesta(fila);
  },

  // Borrado FÍSICO: la fila desaparece de la tabla. Compárese con
  // SocioModel.enviarAPapelera(), que solo marca la fila.
  async eliminar(id) {
    await db.consultar('DELETE FROM pagos WHERE id = ?', [id]);
  },
};

module.exports = PagoModel;
