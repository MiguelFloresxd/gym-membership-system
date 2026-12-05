const ReporteModel = require('../models/reporte.model');
const MembresiaModel = require('../models/membresia.model');
const ConfiguracionModel = require('../models/configuracion.model');
const { camposDesconocidos } = require('../utils/validacion');
const { hoy, esFechaValida, sumarDias, sumarMeses, diasEntre, inicioDelDiaUtc, aMomentoLocal } = require('../utils/fechas');

const MAX_MESES = 24;
const MAX_DIAS_ASISTENCIA = 92; // un trimestre: más que eso ya no se lee día por día
const DIAS_POR_DEFECTO = 28;    // cuatro semanas: cada día de la semana aparece 4 veces

const redondear = (n) => Math.round(n * 100) / 100;

// Lee ?desde=&hasta= y devuelve { desde, hasta } o { error }. Sin fechas, son
// las últimas cuatro semanas, hoy incluido (por eso 27 y no 28).
function leerRango(query) {
  const hasta = query.hasta ?? hoy();
  const desde = query.desde ?? sumarDias(hasta, -(DIAS_POR_DEFECTO - 1));

  if (!esFechaValida(desde) || !esFechaValida(hasta)) {
    return { error: 'desde y hasta deben ser fechas reales con el formato YYYY-MM-DD' };
  }
  if (desde > hasta) {
    return { error: 'desde no puede ser posterior a hasta' };
  }
  if (hasta > hoy()) {
    return { error: 'hasta no puede ser posterior a hoy: el reporte mostraría días que no ocurrieron' };
  }
  if (diasEntre(desde, hasta) + 1 > MAX_DIAS_ASISTENCIA) {
    return { error: `El rango no puede pasar de ${MAX_DIAS_ASISTENCIA} días` };
  }
  return { desde, hasta };
}

const ReportesController = {
  // GET /api/reportes/cobros?meses=6
  // Lo cobrado en cada uno de los últimos N meses, el actual incluido.
  async cobros(req, res) {
    const desconocidos = camposDesconocidos(req.query, ['meses']);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Parámetro no permitido: ${desconocidos.join(', ')}` });
    }

    // Lo que llega por la URL siempre es texto: "6" -> 6.
    const meses = req.query.meses === undefined ? 6 : Number(req.query.meses);
    if (!Number.isInteger(meses) || meses < 1 || meses > MAX_MESES) {
      return res.status(400).json({ mensaje: `meses debe ser un número entero entre 1 y ${MAX_MESES}` });
    }

    // Primer día del mes actual, retrocedido meses - 1 meses.
    // Con meses = 6 en noviembre: desde el 1 de junio.
    const desde = sumarMeses(`${hoy().slice(0, 7)}-01`, -(meses - 1));
    const filas = await ReporteModel.cobrosPorMes(desde);

    // La base solo devuelve los meses que tuvieron pagos. Para el gráfico
    // hacen falta TODOS, también los que quedaron en 0.
    const lista = [];
    for (let i = 0; i < meses; i++) {
      const mes = sumarMeses(desde, i).slice(0, 7);
      const fila = filas.find((f) => f.mes === mes);
      lista.push({ mes, total: fila ? fila.total : 0, pagos: fila ? fila.pagos : 0 });
    }

    return res.json({
      desde,
      hasta: hoy(),
      total: redondear(lista.reduce((suma, m) => suma + m.total, 0)),
      pagos: lista.reduce((suma, m) => suma + m.pagos, 0),
      meses: lista,
    });
  },

  // GET /api/reportes/membresias
  // Cuántos socios hay en cada estado, según su ÚLTIMA membresía, y cuánto
  // falta cobrar.
  async membresias(req, res) {
    const fecha = hoy();

    // Un Set responde "¿está este id?" de inmediato, sin recorrer una lista.
    const activos = new Set(await ReporteModel.idsDeSociosActivos());

    // listar() ya trae cada membresía con su estado (calcularEstado) y su
    // saldo. Se piden TODAS en una sola consulta. Pedir la última de cada
    // socio con ultimaDeSocio() serían tantas consultas como socios (el
    // problema "N + 1"): con 500 socios, 501 viajes a la base.
    const todas = await MembresiaModel.listar();

    // La última de cada socio, con la misma regla del check-in: la que
    // termina más tarde; si empatan, la de id mayor.
    const ultima = new Map();
    for (const m of todas) {
      const actual = ultima.get(m.socioId);
      if (!actual || m.fechaFin > actual.fechaFin || (m.fechaFin === actual.fechaFin && m.id > actual.id)) {
        ultima.set(m.socioId, m);
      }
    }

    const porEstado = { vigente: 0, 'por-vencer': 0, vencida: 0, congelada: 0, 'sin-membresia': 0 };
    for (const socioId of activos) {
      const m = ultima.get(socioId);
      porEstado[m ? m.estado : 'sin-membresia'] += 1;
    }

    // Deuda: TODAS las membresías de socios activos con saldo positivo,
    // no solo la última (una vencida también puede deber).
    const conDeuda = todas.filter((m) => activos.has(m.socioId) && m.saldoPendiente > 0);

    // Cuántos días cuenta "por vencer" hoy: la pantalla lo muestra junto al gráfico.
    const { diasAviso } = await ConfiguracionModel.obtener();

    return res.json({
      fecha,
      socios: activos.size,
      diasAviso,
      porEstado,
      porCobrar: {
        membresias: conDeuda.length,
        total: redondear(conDeuda.reduce((suma, m) => suma + m.saldoPendiente, 0)),
      },
    });
  },

  // GET /api/reportes/asistencia?desde=2026-10-08&hasta=2026-11-04
  // Ingresos por día, por día de la semana y por hora, en hora LOCAL.
  async asistencia(req, res) {
    const desconocidos = camposDesconocidos(req.query, ['desde', 'hasta']);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Parámetro no permitido: ${desconocidos.join(', ')}` });
    }

    const rango = leerRango(req.query);
    if (rango.error) {
      return res.status(400).json({ mensaje: rango.error });
    }
    const { desde, hasta } = rango;

    // De la medianoche local de "desde" a la medianoche local del día
    // SIGUIENTE a "hasta", traducidas a UTC (así está guardado momento).
    const filas = await ReporteModel.ingresosEntre(inicioDelDiaUtc(desde), inicioDelDiaUtc(sumarDias(hasta, 1)));

    // Todos los casilleros en 0 antes de contar: un día o una hora sin
    // nadie también tiene que aparecer en el gráfico.
    const dias = [];
    for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
      dias.push({ fecha: f, permitidos: 0, denegados: 0 });
    }

    const porDiaSemana = [1, 2, 3, 4, 5, 6, 7].map((dia) => ({ dia, permitidos: 0 }));
    const porHora = Array.from({ length: 24 }, (_, hora) => ({ hora, permitidos: 0 }));

    for (const fila of filas) {
      const local = aMomentoLocal(fila.momento);
      const dia = dias.find((d) => d.fecha === local.fecha);
      if (!dia) continue; // solo pasaría si la PC cambió de zona horaria

      if (fila.resultado === 'denegado') {
        dia.denegados += 1;
        continue; // un intento rechazado no es asistencia
      }

      dia.permitidos += 1;
      porDiaSemana[local.diaSemana - 1].permitidos += 1;
      porHora[local.horaNumero].permitidos += 1;
    }

    return res.json({
      desde,
      hasta,
      permitidos: dias.reduce((suma, d) => suma + d.permitidos, 0),
      denegados: dias.reduce((suma, d) => suma + d.denegados, 0),
      dias,
      porDiaSemana,
      porHora,
    });
  },

  // GET /api/reportes/asistencia/2026-11-04
  // Quién marcó ese día, el más reciente primero (la tabla de recepción).
  async asistenciaDelDia(req, res) {
    const { fecha } = req.params;
    if (!esFechaValida(fecha)) {
      return res.status(400).json({ mensaje: `"${fecha}" no es una fecha real con el formato YYYY-MM-DD` });
    }

    const filas = await ReporteModel.ingresosConSocioEntre(inicioDelDiaUtc(fecha), inicioDelDiaUtc(sumarDias(fecha, 1)));
    const ingresos = filas.map(({ momento, ...resto }) => ({ ...resto, hora: aMomentoLocal(momento).hora }));

    return res.json({
      fecha,
      permitidos: ingresos.filter((i) => i.resultado === 'permitido').length,
      denegados: ingresos.filter((i) => i.resultado === 'denegado').length,
      ingresos,
    });
  },

  // GET /api/reportes/ventas?desde=2026-11-01&hasta=2026-11-08&usuarioId=2
  // Membresías vendidas en el rango, por usuario. Sin fechas: este mes.
  async ventas(req, res) {
    const desconocidos = camposDesconocidos(req.query, ['desde', 'hasta', 'usuarioId']);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Parámetro no permitido: ${desconocidos.join(', ')}` });
    }

    // Por defecto, del día 1 del mes a hoy. Los mismos límites que la asistencia.
    const hasta = req.query.hasta ?? hoy();
    const rango = leerRango({ desde: req.query.desde ?? `${hasta.slice(0, 7)}-01`, hasta });
    if (rango.error) {
      return res.status(400).json({ mensaje: rango.error });
    }

    let usuarioId = null;
    if (req.query.usuarioId !== undefined) {
      usuarioId = Number(req.query.usuarioId);
      if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
        return res.status(400).json({ mensaje: 'usuarioId debe ser un id válido' });
      }
    }

    // El mismo rango de días locales traducido a UTC que la asistencia.
    let ventas = await ReporteModel.ventasEntre(inicioDelDiaUtc(rango.desde), inicioDelDiaUtc(sumarDias(rango.hasta, 1)));
    if (usuarioId) ventas = ventas.filter((v) => v.usuarioId === usuarioId);

    // Un resumen por vendedor: cuántas vendió y por cuánto.
    const porUsuario = new Map();
    for (const v of ventas) {
      const fila = porUsuario.get(v.usuarioId) ?? { usuarioId: v.usuarioId, nombre: v.vendidaPor, activo: v.vendedorActivo, membresias: 0, total: 0 };
      fila.membresias += 1;
      fila.total = redondear(fila.total + v.precioAcordado);
      porUsuario.set(v.usuarioId, fila);
    }

    return res.json({
      desde: rango.desde,
      hasta: rango.hasta,
      membresias: ventas.length,
      total: redondear(ventas.reduce((suma, v) => suma + v.precioAcordado, 0)),
      // El que más vendió primero.
      porUsuario: [...porUsuario.values()].sort((a, b) => b.total - a.total),
      ventas: ventas.map(({ momento, vendedorActivo, ...resto }) => ({ ...resto, fecha: aMomentoLocal(momento).fecha })),
    });
  },
};

module.exports = ReportesController;
