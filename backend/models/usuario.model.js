const db = require('../db');

// Las columnas que pueden salir hacia la pantalla. password_hash NUNCA va
// en una respuesta, ni siquiera cifrado: no tiene por qué viajar.
const COLUMNAS_PUBLICAS = 'id, nombre, email, rol, activo, creado_en';

function aRespuesta(fila) {
  if (!fila) return null;
  return {
    id: fila.id,
    nombre: fila.nombre,
    email: fila.email,
    rol: fila.rol,
    activo: db.aBooleano(fila.activo),
    creadoEn: db.aFechaTexto(fila.creado_en),
  };
}

const UsuarioModel = {
  // Solo para el login: es la única consulta que trae password_hash.
  async buscarParaLogin(email) {
    return db.unaFila('SELECT * FROM usuarios WHERE email = ?', [email]);
  },

  // Activos primero; dentro de cada grupo, por nombre.
  async listar() {
    const filas = await db.consultar(`SELECT ${COLUMNAS_PUBLICAS} FROM usuarios ORDER BY activo DESC, nombre`);
    return filas.map(aRespuesta);
  },

  async buscarPorId(id) {
    return aRespuesta(await db.unaFila(`SELECT ${COLUMNAS_PUBLICAS} FROM usuarios WHERE id = ?`, [id]));
  },

  // ¿Ese email ya lo usa OTRO usuario? exceptoId sirve al editar: el propio
  // usuario puede conservar su email sin chocar consigo mismo.
  async emailEnUso(email, exceptoId = null) {
    const fila = await db.unaFila('SELECT id FROM usuarios WHERE email = ? AND id <> ?', [email, exceptoId ?? 0]);
    return Boolean(fila); // unaFila devuelve undefined si no hay fila
  },

  // Cuántos administradores pueden entrar hoy al sistema.
  async contarAdministradoresActivos() {
    const fila = await db.unaFila("SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'admin' AND activo = ?", [true]);
    return Number(fila.n);
  },

  async crear({ nombre, email, passwordHash, rol }) {
    const fila = await db.unaFila(
      `INSERT INTO usuarios (nombre, email, password_hash, rol)
       VALUES (?, ?, ?, ?)
       RETURNING ${COLUMNAS_PUBLICAS}`,
      [nombre, email, passwordHash, rol]
    );
    return aRespuesta(fila);
  },

  // Solo nombre, email y rol. La contraseña y el estado tienen su propia
  // acción: un formulario de edición no debería poder pisarlos por error.
  async actualizar(id, { nombre, email, rol }) {
    const fila = await db.unaFila(
      `UPDATE usuarios SET nombre = ?, email = ?, rol = ?
       WHERE id = ?
       RETURNING ${COLUMNAS_PUBLICAS}`,
      [nombre, email, rol, id]
    );
    return aRespuesta(fila);
  },

  async cambiarActivo(id, activo) {
    const fila = await db.unaFila(
      `UPDATE usuarios SET activo = ? WHERE id = ? RETURNING ${COLUMNAS_PUBLICAS}`,
      [activo, id]
    );
    return aRespuesta(fila);
  },

  async cambiarPassword(id, passwordHash) {
    await db.consultar('UPDATE usuarios SET password_hash = ? WHERE id = ?', [passwordHash, id]);
  },
};

module.exports = UsuarioModel;
