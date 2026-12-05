const db = require('../db');
const { hoy, diasEntre } = require('../utils/fechas');
const { calcularEstado } = require('../utils/estado-membresia');
const ConfiguracionModel = require('./configuracion.model');

// Una membresía sola dice poco ("socio 1, plan 2"). El JOIN trae el nombre
// del socio y del plan en la misma consulta, para que la pantalla no tenga
// que pedirlos aparte.
// La subconsulta suma los pagos de cada membresía. COALESCE convierte en 0
// el NULL que devuelve SUM cuando la membresía todavía no tiene pagos.
const CONSULTA_BASE = `
  SELECT m.*,
         s.dni, s.nombre AS socio_nombre, s.paterno, s.materno,
         t.nombre AS plan_nombre,
         u.nombre AS vendida_por,
         (SELECT COALESCE(SUM(p.monto), 0) FROM pagos p WHERE p.membresia_id = m.id) AS total_pagado
  FROM membresias m
  JOIN socios s ON s.id = m.socio_id
  JOIN tipos_membresia t ON t.id = m.tipo_membresia_id
  LEFT JOIN usuarios u ON u.id = m.usuario_id`;

function aRespuesta(fila, diasAviso) {
  if (!fila) return null;

  const fechaFin = db.aFecha(fila.fecha_fin);
  const congeladaDesde = db.aFecha(fila.congelada_desde);
  const fechaDeHoy = hoy();
  const precioAcordado = db.aNumero(fila.precio_acordado);
  const totalPagado = db.aNumero(fila.total_pagado);

  return {
    id: fila.id,
    socioId: fila.socio_id,
    socioDni: fila.dni,
    socioNombre: [fila.socio_nombre, fila.paterno, fila.materno].filter(Boolean).join(' '),
    tipoMembresiaId: fila.tipo_membresia_id,
    planNombre: fila.plan_nombre,
    precioAcordado,
    fechaInicio: db.aFecha(fila.fecha_inicio),
    fechaFin,
    congeladaDesde,
    // Calculados en cada respuesta, no guardados:
    estado: calcularEstado({ fechaFin, congeladaDesde }, fechaDeHoy, diasAviso),
    diasRestantes: diasEntre(fechaDeHoy, fechaFin),
    totalPagado,
    // Negativo = saldo a favor del socio (pagó de más, un adelanto).
    // Se redondea a 2 decimales para que 120 - 50 - 70.1 no dé -0.09999999.
    saldoPendiente: Math.round((precioAcordado - totalPagado) * 100) / 100,
    usuarioId: fila.usuario_id,
    vendidaPor: fila.vendida_por, // nombre de quien la vendió
    creadoEn: db.aFechaTexto(fila.creado_en),
  };
}

// Los días de aviso se leen de la configuración UNA vez por consulta (no
// una vez por fila) y se usan para calcular el estado de todas las filas.
// Si el administrador los cambia, la próxima consulta ya usa el valor nuevo.
async function conEstado(filas) {
  const { diasAviso } = await ConfiguracionModel.obtener();
  return filas.map((fila) => aRespuesta(fila, diasAviso));
}

async function unaConEstado(fila) {
  if (!fila) return null;
  const [membresia] = await conEstado([fila]);
  return membresia;
}

const MembresiaModel = {
  // Las más recientes primero.
  async listar() {
    const filas = await db.consultar(`${CONSULTA_BASE} ORDER BY m.fecha_inicio DESC, m.id DESC`);
    return conEstado(filas);
  },

  async listarPorSocio(socioId) {
    const filas = await db.consultar(
      `${CONSULTA_BASE} WHERE m.socio_id = ? ORDER BY m.fecha_inicio DESC, m.id DESC`,
      [socioId]
    );
    return conEstado(filas);
  },

  async buscarPorId(id) {
    return unaConEstado(await db.unaFila(`${CONSULTA_BASE} WHERE m.id = ?`, [id]));
  },

  // La que decide si el socio puede entrar. Se ordena por FECHA DE FIN, no
  // de inicio: si renovó antes de que venza la actual, la renovación termina
  // después y es la que manda. Una congelada también puede ser la última, y
  // así el check-in puede decir el motivo correcto del rechazo.
  async ultimaDeSocio(socioId) {
    return unaConEstado(
      await db.unaFila(
        `${CONSULTA_BASE} WHERE m.socio_id = ? ORDER BY m.fecha_fin DESC, m.id DESC LIMIT 1`,
        [socioId]
      )
    );
  },

  // RETURNING devuelve solo la fila de membresias, sin los nombres del JOIN.
  // Por eso se toma el id y se vuelve a leer con buscarPorId().
  // usuarioId = quien la vende (el usuario con sesión iniciada).
  async crear({ socioId, tipoMembresiaId, precioAcordado, fechaInicio, fechaFin, usuarioId }) {
    const { id } = await db.unaFila(
      `INSERT INTO membresias (socio_id, tipo_membresia_id, precio_acordado, fecha_inicio, fecha_fin, usuario_id)
       VALUES (?, ?, ?, ?, ?, ?)
       RETURNING id`,
      [socioId, tipoMembresiaId, precioAcordado, fechaInicio, fechaFin, usuarioId]
    );
    return this.buscarPorId(id);
  },

  async congelar(id, desde) {
    await db.consultar('UPDATE membresias SET congelada_desde = ? WHERE id = ?', [desde, id]);
    return this.buscarPorId(id);
  },

  async descongelar(id, nuevaFechaFin) {
    await db.consultar(
      'UPDATE membresias SET congelada_desde = NULL, fecha_fin = ? WHERE id = ?',
      [nuevaFechaFin, id]
    );
    return this.buscarPorId(id);
  },
};

module.exports = MembresiaModel;
