const IngresoModel = require('../models/ingreso.model');
const SocioModel = require('../models/socio.model');
const MembresiaModel = require('../models/membresia.model');
const TipoMembresiaModel = require('../models/tipo-membresia.model');
const ConfiguracionModel = require('../models/configuracion.model');
const RostroModel = require('../models/rostro.model');
const { normalizar, esVectorValido } = require('../utils/similitud');
const { camposDesconocidos, textoLimpio } = require('../utils/validacion');
const { horaActual } = require('../utils/fechas');

// Los mismos textos del sistema original (RegistrarIngresoPorDniCasoDeUso).
function mensajePara(estado, diasRestantes, duplicado) {
  if (estado === 'vigente') {
    return duplicado ? 'Adelante. (Ya habías marcado hace un rato; no se duplica el registro.)' : 'Adelante.';
  }
  if (estado === 'por-vencer') {
    if (diasRestantes <= 0) return 'Adelante. Tu membresía vence hoy.';
    if (diasRestantes === 1) return 'Adelante. Tu membresía vence mañana.';
    return `Adelante. Tu membresía vence en ${diasRestantes} días.`;
  }
  if (estado === 'vencida') {
    return diasRestantes === -1
      ? 'Membresía vencida ayer. Debes renovar para ingresar.'
      : `Membresía vencida hace ${-diasRestantes} días. Debes renovar para ingresar.`;
  }
  // Congelada: el kiosco no descongela, porque descongelar corre la fecha
  // de fin. Es una acción del mostrador.
  return 'Membresía congelada. Debes reactivarla en recepción para ingresar.';
}

// Arma la respuesta: todo lo que la pantalla necesita, en un solo objeto.
function respuesta({ extra = {}, ingreso, duplicado, socio, membresia, mensaje }) {
  return {
    via: 'dni',
    ...extra, // { via: 'rostro', parecido } cuando entró por reconocimiento facial
    id: ingreso ? ingreso.id : null,
    resultado: ingreso ? ingreso.resultado : 'permitido',
    duplicado,
    motivo: ingreso ? ingreso.motivo : null,
    socioId: socio.id,
    socioDni: socio.dni,
    socioNombre: socio.nombreCompleto,
    planNombre: membresia ? membresia.planNombre : null,
    fechaFin: membresia ? membresia.fechaFin : null,
    estadoMembresia: membresia ? membresia.estado : null,
    diasRestantes: membresia ? membresia.diasRestantes : null,
    saldoPendiente: membresia ? membresia.saldoPendiente : null,
    mensaje,
  };
}

// La decisión de dejar entrar, igual venga el socio por DNI o por su rostro:
// membresía, horario del plan y minutos de espera. Responde ella misma.
async function decidirIngreso(socio, usuarioId, res, extra = {}) {
  const membresia = await MembresiaModel.ultimaDeSocio(socio.id);

  // 1. Nunca contrató nada: se deniega, pero el intento queda registrado.
  if (!membresia) {
    const ingreso = await IngresoModel.crear({
      socioId: socio.id, membresiaId: null, resultado: 'denegado',
      estadoMembresia: null, motivo: 'sin-membresia', usuarioId,
    });
    return res.status(201).location(`/api/ingresos/${ingreso.id}`).json(
      respuesta({ extra, ingreso, duplicado: false, socio, membresia: null, mensaje: 'No tienes ninguna membresía contratada.' })
    );
  }

  // 2. El estado lo calcula la misma función de siempre (calcularEstado),
  //    ya aplicada por el modelo. Por vencer deja entrar: es un aviso.
  let motivo = null;
  let mensaje = mensajePara(membresia.estado, membresia.diasRestantes, false);

  if (membresia.estado === 'vencida' || membresia.estado === 'congelada') {
    motivo = membresia.estado;
  } else {
    // 3. Horario del plan. El sistema original lo guarda pero no lo revisa;
    //    aquí sí. Sin horario, el plan vale todo el día.
    const plan = await TipoMembresiaModel.buscarPorId(membresia.tipoMembresiaId);
    const hora = horaActual();
    const { horarioInicio: ini, horarioFin: fin } = plan;
    if ((ini && hora < ini) || (fin && hora > fin)) {
      motivo = 'fuera-de-horario';
      mensaje = `Fuera de horario. Tu plan ${plan.nombre} permite ingresar de ${ini ?? '00:00'} a ${fin ?? '23:59'}.`;
    }
  }

  const permitido = motivo === null;

  // 4. Ya marcó hace un rato: se le deja pasar, pero no se duplica la fila.
  //    Solo aplica a los permitidos: si alguien insiste tres veces con la
  //    membresía vencida, quedan los tres intentos.
  //    Cuánto es "un rato" lo decide el administrador en Configuración
  //    (0 = se registra cada marcación).
  const { minutosEspera } = await ConfiguracionModel.obtener();
  if (permitido && minutosEspera > 0 && (await IngresoModel.ultimoPermitidoDesde(socio.id, minutosEspera))) {
    return res.json(
      respuesta({
        extra, ingreso: null, duplicado: true, socio, membresia,
        mensaje: mensajePara(membresia.estado, membresia.diasRestantes, true),
      })
    );
  }

  const ingreso = await IngresoModel.crear({
    socioId: socio.id,
    membresiaId: membresia.id,
    resultado: permitido ? 'permitido' : 'denegado',
    estadoMembresia: membresia.estado, // copia del momento: la membresía puede cambiar después
    motivo,
    usuarioId,
  });

  return res.status(201).location(`/api/ingresos/${ingreso.id}`).json(
    respuesta({ extra, ingreso, duplicado: false, socio, membresia, mensaje })
  );
}

const IngresosController = {
  // POST /api/ingresos   { "dni": "45871236" }
  //
  // Decide si el socio puede entrar, deja constancia y responde con todo lo
  // que la pantalla de check-in muestra. Tres respuestas posibles:
  //   201  se registró un ingreso, PERMITIDO o DENEGADO (los dos se guardan)
  //   200  permitido pero ya había marcado hace poco (minutos de espera): no se guarda nada
  //   404  no hay ningún socio con ese DNI: tampoco se guarda nada
  async registrar(req, res) {
    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, ['dni']);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    const dni = textoLimpio(cuerpo.dni);
    if (!dni) {
      return res.status(400).json({ mensaje: 'Ingresa un DNI.' });
    }

    // Un socio en la papelera es, para la puerta, un socio que no existe.
    const socio = await SocioModel.buscarPorDni(dni);
    if (!socio || socio.enPapelera) {
      return res.status(404).json({ mensaje: `No existe un socio con DNI ${dni}.` });
    }

    // usuarioId: quién abrió el kiosco que registra este ingreso.
    return decidirIngreso(socio, req.kiosco.sub, res);
  },

  // POST /api/ingresos/rostro   { "vector": [128 números] }
  // El kiosco ya encontró una cara y calculó su vector en el navegador. Aquí
  // se busca a quién se parece más. Si nadie llega al umbral:
  //   404  no se reconoció a nadie (no se guarda nada; puede marcar con DNI)
  async reconocer(req, res) {
    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, ['vector']);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }
    if (!esVectorValido(cuerpo.vector)) {
      return res.status(400).json({ mensaje: 'El vector debe tener 128 números' });
    }

    const candidato = normalizar(cuerpo.vector);
    const { umbralRostro } = await ConfiguracionModel.obtener();

    const mejor = await RostroModel.masParecido(candidato);
    const parecido = mejor.parecido;

    if (parecido < umbralRostro) {
      return res.status(404).json({ mensaje: 'No te reconocimos. Marca con tu DNI.', parecido, umbral: umbralRostro });
    }

    const socio = await SocioModel.buscarPorId(mejor.socioId);
    return decidirIngreso(socio, req.kiosco.sub, res, { via: 'rostro', parecido });
  },

  // GET /api/ingresos/rostro/estado  -> para la línea de diagnóstico del kiosco
  async estadoRostros(req, res) {
    const todos = await RostroModel.todos();
    const { umbralRostro } = await ConfiguracionModel.obtener();
    return res.json({
      sociosConRostro: new Set(todos.map((r) => r.socioId)).size,
      muestras: todos.length,
      umbral: umbralRostro,
    });
  },

  // GET /api/socios/:id/ingresos  -> los últimos 30 intentos del socio
  async listarDeSocio(req, res) {
    const socioId = Number(req.params.id);
    if (!(await SocioModel.buscarPorId(socioId))) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }
    return res.json(await IngresoModel.listarPorSocio(socioId));
  },
};

module.exports = IngresosController;
