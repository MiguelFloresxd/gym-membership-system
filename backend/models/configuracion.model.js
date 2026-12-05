const db = require('../db');
const { aMomentoLocal } = require('../utils/fechas');

// Si la fila faltara (alguien la borró a mano), el sistema sigue
// funcionando con los mismos valores que pone el script.
const POR_DEFECTO = {
  nombreGimnasio: 'GymFit360',
  domicilio: null,
  telefono: null,
  ruc: null,
  diasAviso: 5,
  minutosEspera: 30,
  umbralRostro: 0.363,
  actualizadoEn: null,
  actualizadoPor: null,
};

// camelCase (como llega de la pantalla) -> columna de la tabla.
// Solo estos campos se pueden cambiar; el UPDATE se arma con esta lista.
const COLUMNAS = {
  nombreGimnasio: 'nombre_gimnasio',
  domicilio: 'domicilio',
  telefono: 'telefono',
  ruc: 'ruc',
  diasAviso: 'dias_aviso',
  minutosEspera: 'minutos_espera',
  umbralRostro: 'umbral_rostro',
};

function aRespuesta(fila) {
  if (!fila) return { ...POR_DEFECTO };
  // La base guarda el momento en UTC; la pantalla lo muestra en hora local.
  const momentoUtc = db.aFechaTexto(fila.actualizado_en);
  const local = momentoUtc ? aMomentoLocal(momentoUtc) : null;
  return {
    nombreGimnasio: fila.nombre_gimnasio,
    domicilio: fila.domicilio,
    telefono: fila.telefono,
    ruc: fila.ruc,
    diasAviso: db.aNumero(fila.dias_aviso),
    minutosEspera: db.aNumero(fila.minutos_espera),
    umbralRostro: db.aNumero(fila.umbral_rostro),
    actualizadoEn: local ? `${local.fecha} ${local.hora}` : null, // "2026-11-13 13:54", hora local
    actualizadoPor: fila.actualizado_por_nombre ?? null, // nombre de quien la cambió por última vez
  };
}

const ConfiguracionModel = {
  // Siempre la fila 1: la configuración es una sola.
  async obtener() {
    return aRespuesta(
      await db.unaFila(
        `SELECT c.*, u.nombre AS actualizado_por_nombre
         FROM configuracion c
         LEFT JOIN usuarios u ON u.id = c.actualizado_por
         WHERE c.id = 1`
      )
    );
  },

  // Lo que se muestra en la portada, sin iniciar sesión: ni RUC ni reglas.
  async publica() {
    const { nombreGimnasio, domicilio, telefono } = await this.obtener();
    return { nombreGimnasio, domicilio, telefono };
  },

  // cambios: solo los campos que llegaron, ya validados por el controlador.
  // Además deja constancia de quién y cuándo.
  async actualizar(cambios, usuarioId) {
    const campos = Object.keys(cambios);
    const sets = campos.map((campo) => `${COLUMNAS[campo]} = ?`);
    const valores = campos.map((campo) => cambios[campo]);
    await db.consultar(
      `UPDATE configuracion
       SET ${sets.join(', ')}, actualizado_en = ${db.AHORA}, actualizado_por = ?
       WHERE id = 1`,
      [...valores, usuarioId]
    );
    return this.obtener();
  },
};

module.exports = ConfiguracionModel;
