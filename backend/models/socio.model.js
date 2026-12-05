const db = require('../db');
 
function aRespuesta(fila) {
  if (!fila) return null;
  return {
    id: fila.id,
    dni: fila.dni,
    nombre: fila.nombre,
    paterno: fila.paterno,
    materno: fila.materno,
    nombreCompleto: [fila.nombre, fila.paterno, fila.materno].filter(Boolean).join(' '),
    telefono: fila.telefono,
    observaciones: fila.observaciones,
    creadoEn: db.aFechaTexto(fila.creado_en),
    enPapelera: fila.eliminado_en !== null,
  };
}
 
const SocioModel = {
  // Más nuevos primero, como en el sistema real: en recepción casi siempre se
  // busca al socio que se acaba de registrar. El "id DESC" desempata a los
  // que se crearon en el mismo segundo.
  async listar({ buscar, papelera = false } = {}) {
    if (!buscar) {
      const filas = await db.consultar(
        `SELECT * FROM socios
         WHERE (eliminado_en IS NOT NULL) = ?
         ORDER BY creado_en DESC, id DESC`,
        [papelera]
      );
      return filas.map(aRespuesta);
    }
 
    // db.CONTIENE vale LIKE en SQLite e ILIKE en PostgreSQL: solo ILIKE
    // ignora mayúsculas allá. Ninguno de los dos ignora las tildes.
    const patron = `%${buscar}%`;
    const filas = await db.consultar(
      `SELECT * FROM socios
       WHERE (eliminado_en IS NOT NULL) = ?
         AND (dni ${db.CONTIENE} ?
              OR (nombre || ' ' || paterno || ' ' || COALESCE(materno, '')) ${db.CONTIENE} ?)
       ORDER BY creado_en DESC, id DESC`,
      [papelera, patron, patron]
    );
    return filas.map(aRespuesta);
  },
 
  async buscarPorId(id) {
    return aRespuesta(await db.unaFila('SELECT * FROM socios WHERE id = ?', [id]));
  },
 
  // Incluye a los que están en la papelera a propósito: el DNI sigue
  // ocupado mientras la fila exista.
  async buscarPorDni(dni) {
    return aRespuesta(await db.unaFila('SELECT * FROM socios WHERE dni = ?', [dni]));
  },
 
  // RETURNING * devuelve la fila recién insertada, con el id que generó la
  // base. Funciona igual en los dos motores, así que no hace falta una
  // segunda consulta para recuperarla.
  async crear({ dni, nombre, paterno, materno, telefono, observaciones }) {
    const fila = await db.unaFila(
      `INSERT INTO socios (dni, nombre, paterno, materno, telefono, observaciones)
       VALUES (?, ?, ?, ?, ?, ?)
       RETURNING *`,
      [dni, nombre, paterno, materno, telefono, observaciones]
    );
    return aRespuesta(fila);
  },
 
  async actualizar(id, { dni, nombre, paterno, materno, telefono, observaciones }) {
    const fila = await db.unaFila(
      `UPDATE socios
       SET dni = ?, nombre = ?, paterno = ?, materno = ?, telefono = ?, observaciones = ?
       WHERE id = ?
       RETURNING *`,
      [dni, nombre, paterno, materno, telefono, observaciones, id]
    );
    return aRespuesta(fila);
  },
 
  async enviarAPapelera(id) {
    await db.consultar(`UPDATE socios SET eliminado_en = ${db.AHORA} WHERE id = ?`, [id]);
  },
 
  async restaurar(id) {
    const fila = await db.unaFila(
      'UPDATE socios SET eliminado_en = NULL WHERE id = ? RETURNING *',
      [id]
    );
    return aRespuesta(fila);
  },
};
 
module.exports = SocioModel;
