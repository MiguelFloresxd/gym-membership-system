const db = require('../db');

// Consultas de SOLO LECTURA para los reportes. No crean ni cambian nada:
// leen lo que ya guardaron pagos, membresías e ingresos y lo resumen.
// Por eso este modelo no tiene aRespuesta() para una tabla: cada consulta
// devuelve justo las columnas que su reporte necesita.

const ReporteModel = {
  // Lo cobrado por mes desde una fecha. GROUP BY junta todas las filas de
  // un mismo mes en una sola y SUM/COUNT trabajan sobre cada grupo.
  // El mes sale de la fecha como texto: "2026-10-15" -> "2026-10".
  // Un mes sin pagos NO aparece en el resultado: el controlador rellena
  // esos huecos con 0.
  async cobrosPorMes(desde) {
    const filas = await db.consultar(
      `SELECT SUBSTR(CAST(fecha_pago AS TEXT), 1, 7) AS mes,
              SUM(monto) AS total,
              COUNT(*)   AS pagos
       FROM pagos
       WHERE fecha_pago >= ?
       GROUP BY mes
       ORDER BY mes`,
      [desde]
    );
    return filas.map((f) => ({ mes: f.mes, total: db.aNumero(f.total), pagos: Number(f.pagos) }));
  },

  // Los ids de los socios que NO están en la papelera.
  async idsDeSociosActivos() {
    const filas = await db.consultar('SELECT id FROM socios WHERE eliminado_en IS NULL');
    return filas.map((f) => f.id);
  },

  // Los intentos de ingreso entre dos instantes UTC: desde incluido, hasta
  // EXCLUIDO (< y no <=), para no perder nada del último segundo del día.
  // Solo dos columnas: con ellas se cuenta todo el reporte de asistencia.
  async ingresosEntre(desdeUtc, hastaUtc) {
    const filas = await db.consultar(
      `SELECT momento, resultado
       FROM ingresos
       WHERE momento >= ? AND momento < ?`,
      [desdeUtc, hastaUtc]
    );
    return filas.map((f) => ({ momento: db.aFechaTexto(f.momento), resultado: f.resultado }));
  },

  // Lo mismo, pero con el socio de cada fila: es la tabla del detalle del día.
  async ingresosConSocioEntre(desdeUtc, hastaUtc) {
    const filas = await db.consultar(
      `SELECT i.id, i.momento, i.resultado, i.motivo, i.estado_membresia,
              s.id AS socio_id, s.dni, s.nombre, s.paterno, s.materno
       FROM ingresos i
       JOIN socios s ON s.id = i.socio_id
       WHERE i.momento >= ? AND i.momento < ?
       ORDER BY i.momento DESC, i.id DESC`,
      [desdeUtc, hastaUtc]
    );
    return filas.map((f) => ({
      id: f.id,
      momento: db.aFechaTexto(f.momento),
      resultado: f.resultado,
      motivo: f.motivo,
      estadoMembresia: f.estado_membresia,
      socioId: f.socio_id,
      socioDni: f.dni,
      socioNombre: [f.nombre, f.paterno, f.materno].filter(Boolean).join(' '),
    }));
  },

  // Las membresías VENDIDAS entre dos instantes UTC: la fecha de venta es
  // creado_en, el momento en que se contrató (no la fecha de inicio, que
  // puede ser otro día). LEFT JOIN con usuarios: si el vendedor no existiera,
  // un JOIN normal haría desaparecer la venta del reporte sin avisar.
  async ventasEntre(desdeUtc, hastaUtc) {
    const filas = await db.consultar(
      `SELECT m.id, m.creado_en, m.precio_acordado, m.usuario_id,
              u.nombre AS vendida_por, u.activo AS vendedor_activo,
              s.id AS socio_id, s.nombre, s.paterno, s.materno,
              t.nombre AS plan_nombre,
              (SELECT COALESCE(SUM(p.monto), 0) FROM pagos p WHERE p.membresia_id = m.id) AS total_pagado
       FROM membresias m
       JOIN socios s ON s.id = m.socio_id
       JOIN tipos_membresia t ON t.id = m.tipo_membresia_id
       LEFT JOIN usuarios u ON u.id = m.usuario_id
       WHERE m.creado_en >= ? AND m.creado_en < ?
       ORDER BY m.creado_en DESC, m.id DESC`,
      [desdeUtc, hastaUtc]
    );
    return filas.map((f) => {
      const precio = db.aNumero(f.precio_acordado);
      const pagado = db.aNumero(f.total_pagado);
      return {
        id: f.id,
        momento: db.aFechaTexto(f.creado_en),
        usuarioId: f.usuario_id,
        vendidaPor: f.vendida_por ?? '(usuario eliminado)',
        vendedorActivo: f.vendedor_activo === null ? false : db.aBooleano(f.vendedor_activo),
        socioId: f.socio_id,
        socioNombre: [f.nombre, f.paterno, f.materno].filter(Boolean).join(' '),
        planNombre: f.plan_nombre,
        precioAcordado: precio,
        totalPagado: pagado,
        saldoPendiente: Math.round((precio - pagado) * 100) / 100,
      };
    });
  },
};

module.exports = ReporteModel;
