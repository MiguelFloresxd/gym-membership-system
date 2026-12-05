const db = require('../db');
const { coseno } = require('../utils/similitud');

// Todos los vectores guardados, en memoria. El kiosco puede preguntar varias
// veces por segundo mientras alguien está frente a la cámara: leer la tabla
// entera en cada pregunta sería trabajo repetido. Se vuelve a leer solo
// cuando cambia (al registrar o borrar un rostro).
let cache = null;

const RostroModel = {
  // [{ socioId, vector }] de todos los socios que no están en la papelera.
  async todos() {
    if (cache === null) {
      const filas = await db.consultar(
        `SELECT r.socio_id, r.vector
         FROM rostros_socio r
         JOIN socios s ON s.id = r.socio_id
         WHERE s.eliminado_en IS NULL`
      );
      cache = filas.map((f) => ({ socioId: f.socio_id, vector: f.vector.map(Number) }));
    }
    return cache;
  },

  // El rostro guardado más parecido al candidato (ya normalizado).
  // Se recorre TODO y gana el más parecido: si dos socios se parecen, no
  // debe ganar el primero de la lista solo por estar primero.
  // Lo usan el kiosco (marcar ingreso) y la estación (identificar al socio).
  async masParecido(candidato) {
    let mejor = { socioId: null, parecido: 0 };
    for (const guardado of await this.todos()) {
      const parecido = coseno(candidato, guardado.vector);
      if (parecido > mejor.parecido) mejor = { socioId: guardado.socioId, parecido };
    }
    return { socioId: mejor.socioId, parecido: Number(mejor.parecido.toFixed(3)) };
  },

  async cantidadDeSocio(socioId) {
    const fila = await db.unaFila('SELECT COUNT(*) AS total FROM rostros_socio WHERE socio_id = ?', [socioId]);
    return db.aNumero(fila.total);
  },

  // Reemplaza las muestras del socio por las nuevas, en UNA sola sentencia:
  // el DELETE y el INSERT van juntos (WITH ... ), así que nunca queda el
  // socio a medias, sin las viejas y sin las nuevas.
  async reemplazar(socioId, vectores, usuarioId) {
    const filas = vectores.map(() => '(?, ?, ?)').join(', ');
    const parametros = vectores.flatMap((v) => [socioId, v, usuarioId]);
    await db.consultar(
      `WITH borradas AS (DELETE FROM rostros_socio WHERE socio_id = ?)
       INSERT INTO rostros_socio (socio_id, vector, creado_por) VALUES ${filas}`,
      [socioId, ...parametros]
    );
    cache = null;
  },

  async borrarDeSocio(socioId) {
    const filas = await db.consultar('DELETE FROM rostros_socio WHERE socio_id = ? RETURNING id', [socioId]);
    cache = null;
    return filas.length;
  },

  // Al mandar un socio a la papelera o restaurarlo cambia quién se reconoce.
  olvidarCache() {
    cache = null;
  },

  // ---- la foto de la ficha ----
  async guardarFoto(socioId, jpeg) {
    await db.consultar(
      `INSERT INTO fotos_socio (socio_id, imagen) VALUES (?, ?)
       ON CONFLICT (socio_id) DO UPDATE SET imagen = EXCLUDED.imagen, actualizado_en = ${db.AHORA}`,
      [socioId, jpeg]
    );
  },

  async borrarFoto(socioId) {
    await db.consultar('DELETE FROM fotos_socio WHERE socio_id = ?', [socioId]);
  },

  // La foto como texto "data:image/jpeg;base64,...", lista para un <img>.
  async foto(socioId) {
    const fila = await db.unaFila('SELECT imagen FROM fotos_socio WHERE socio_id = ?', [socioId]);
    return fila ? `data:image/jpeg;base64,${Buffer.from(fila.imagen).toString('base64')}` : null;
  },
};

module.exports = RostroModel;
