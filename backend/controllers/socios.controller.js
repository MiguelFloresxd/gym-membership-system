const SocioModel = require('../models/socio.model');
const MembresiaModel = require('../models/membresia.model');
const IngresoModel = require('../models/ingreso.model');
const RostroModel = require('../models/rostro.model');
const { SesionEjercicioModel } = require('../models/sesion-ejercicio.model');
const { hoy, sumarDias, inicioDelDiaUtc, aMomentoLocal } = require('../utils/fechas');
const { camposDesconocidos, textoLimpio } = require('../utils/validacion');

const CAMPOS_DEL_SOCIO = ['dni', 'nombre', 'paterno', 'materno', 'telefono', 'observaciones'];

// Mismos límites que las columnas del sistema real en PostgreSQL.
const LIMITES = { dni: 20, nombre: 60, paterno: 60, materno: 60, telefono: 30, observaciones: 500 };

// Recibe los seis campos ya combinados (en el alta, lo que llegó; en la
// edición, lo que había más lo que cambió) y devuelve { error } o { datos }.
function validarSocio(entrada) {
  const datos = {};
  for (const campo of CAMPOS_DEL_SOCIO) {
    datos[campo] = textoLimpio(entrada[campo]);
    if (datos[campo] && datos[campo].length > LIMITES[campo]) {
      return { error: `${campo} admite como máximo ${LIMITES[campo]} caracteres` };
    }
  }

  if (!datos.dni) return { error: 'El DNI es obligatorio' };
  if (!datos.nombre) return { error: 'El nombre es obligatorio' };
  if (!datos.paterno) return { error: 'El apellido paterno es obligatorio' };

  return { datos };
}

function mensajeDniOcupado(socio) {
  return socio.enPapelera
    ? `El DNI ${socio.dni} pertenece a un socio que está en la papelera. Restáurelo en lugar de registrarlo de nuevo`
    : `Ya existe un socio con el DNI ${socio.dni}`;
}

const SociosController = {
  // GET /api/socios
  // GET /api/socios?buscar=mamani
  // GET /api/socios?papelera=true
  async listar(req, res) {
    const buscar = textoLimpio(req.query.buscar);
    const papelera = req.query.papelera === 'true';
    return res.json(await SocioModel.listar({ buscar, papelera }));
  },

  // GET /api/socios/:id
  async obtener(req, res) {
    const socio = await SocioModel.buscarPorId(Number(req.params.id));
    if (!socio) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }
    return res.json(socio);
  },

  // GET /api/socios/:id/ficha
  // Todo lo que recepción quiere ver de un socio, armado aquí con las MISMAS
  // reglas del resto del sistema: la membresía actual es la que evalúa el
  // check-in (ultimaDeSocio) y el saldo sale de la misma consulta de pagos.
  async ficha(req, res) {
    const socio = await SocioModel.buscarPorId(Number(req.params.id));
    if (!socio) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }

    // Las cuatro consultas no dependen entre sí: se lanzan a la vez.
    const desde = inicioDelDiaUtc(sumarDias(hoy(), -29)); // los últimos 30 días, hoy incluido
    const [membresiaActual, membresias, ingresos, ultimos30Dias, muestras, foto, sesiones] = await Promise.all([
      MembresiaModel.ultimaDeSocio(socio.id),
      MembresiaModel.listarPorSocio(socio.id),
      IngresoModel.listarPorSocio(socio.id, 10),
      IngresoModel.contarPermitidosDesde(socio.id, desde),
      RostroModel.cantidadDeSocio(socio.id),
      RostroModel.foto(socio.id),
      SesionEjercicioModel.ultimasDeSocio(socio.id, 5),
    ]);

    // Lo que debe en TODAS sus membresías (un saldo negativo es a favor y no resta).
    const porCobrar = membresias.reduce((suma, m) => suma + Math.max(0, m.saldoPendiente), 0);

    return res.json({
      socio,
      membresiaActual,
      cantidadMembresias: membresias.length,
      porCobrar: Math.round(porCobrar * 100) / 100,
      asistencia: { ultimos30Dias },
      foto, // "data:image/jpeg;base64,..." o null
      tieneRostro: muestras > 0,
      // En hora local: así se lee en la pantalla.
      ingresos: ingresos.map((i) => {
        const { fecha, hora } = aMomentoLocal(i.momento);
        return { fecha, hora, resultado: i.resultado, motivo: i.motivo };
      }),
      // Las últimas sesiones en la estación de ejercicio, también en hora local.
      ejercicios: sesiones.map((s) => {
        const { fecha, hora } = aMomentoLocal(s.creadoEn);
        return { id: s.id, fecha, hora, segundos: s.segundos, series: s.series };
      }),
    });
  },

  // POST /api/socios
  async crear(req, res) {
    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, CAMPOS_DEL_SOCIO);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    const { error, datos } = validarSocio(cuerpo);
    if (error) return res.status(400).json({ mensaje: error });

    const existente = await SocioModel.buscarPorDni(datos.dni);
    if (existente) {
      return res.status(409).json({ mensaje: mensajeDniOcupado(existente) });
    }

    const nuevo = await SocioModel.crear(datos);
    return res.status(201).location(`${req.baseUrl}/${nuevo.id}`).json(nuevo);
  },

  // PATCH /api/socios/:id
  // Solo se envían los campos que cambian. Lo que no viene se conserva.
  async actualizar(req, res) {
    const id = Number(req.params.id);
    const actual = await SocioModel.buscarPorId(id);
    if (!actual) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }
    if (actual.enPapelera) {
      return res.status(409).json({ mensaje: 'El socio está en la papelera. Restáurelo antes de editarlo' });
    }

    const cambios = req.body ?? {};
    const desconocidos = camposDesconocidos(cambios, CAMPOS_DEL_SOCIO);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    // Lo que había + lo que cambió, y recién ahí se valida el resultado:
    // así "materno": null borra el materno, pero "nombre": null se rechaza.
    const { error, datos } = validarSocio({ ...actual, ...cambios });
    if (error) return res.status(400).json({ mensaje: error });

    // Corregir el DNI es frecuente en recepción. La unicidad se comprueba
    // excluyendo al propio socio, o no podría guardarse sin cambiar el DNI.
    const conEseDni = await SocioModel.buscarPorDni(datos.dni);
    if (conEseDni && conEseDni.id !== id) {
      return res.status(409).json({ mensaje: mensajeDniOcupado(conEseDni) });
    }

    return res.json(await SocioModel.actualizar(id, datos));
  },

  // DELETE /api/socios/:id
  // No borra la fila: la manda a la papelera. Para el cliente de la API
  // el socio "ya no está", que es lo que DELETE promete; cómo lo resuelve
  // el servidor por dentro es asunto del servidor.
  async eliminar(req, res) {
    const id = Number(req.params.id);
    const socio = await SocioModel.buscarPorId(id);
    if (!socio) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }
    if (socio.enPapelera) {
      return res.status(409).json({ mensaje: 'El socio ya está en la papelera' });
    }

    await SocioModel.enviarAPapelera(id);
    RostroModel.olvidarCache(); // un socio en la papelera ya no se reconoce en la puerta
    // 204: salió bien y no hay nada que devolver. Una respuesta 204 no
    // lleva cuerpo, por eso se usa send() y no json().
    return res.status(204).send();
  },

  // POST /api/socios/:id/restaurar
  // Restaurar es una ACCIÓN, no un dato que el cliente edite. Si se
  // expusiera "eliminadoEn" para cambiarlo con PATCH, el cliente podría
  // escribir cualquier fecha.
  async restaurar(req, res) {
    const id = Number(req.params.id);
    const socio = await SocioModel.buscarPorId(id);
    if (!socio) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }
    if (!socio.enPapelera) {
      return res.status(409).json({ mensaje: 'El socio no está en la papelera' });
    }

    const restaurado = await SocioModel.restaurar(id);
    RostroModel.olvidarCache(); // vuelve a reconocerse
    return res.json(restaurado);
  },
};

module.exports = SociosController;
