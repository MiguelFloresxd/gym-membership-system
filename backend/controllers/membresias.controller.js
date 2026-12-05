const MembresiaModel = require('../models/membresia.model');
const SocioModel = require('../models/socio.model');
const TipoMembresiaModel = require('../models/tipo-membresia.model');
const { camposDesconocidos } = require('../utils/validacion');
const { hoy, esFechaValida, sumarDias, diasEntre, calcularFin } = require('../utils/fechas');
const { ESTADOS } = require('../utils/estado-membresia');

const CAMPOS_DEL_CONTRATO = ['tipoMembresiaId', 'fechaInicio', 'precioAcordado'];

const MembresiasController = {
  // GET /api/membresias
  // GET /api/membresias?estado=por-vencer
  async listar(req, res) {
    const { estado } = req.query;
    if (estado !== undefined && !ESTADOS.includes(estado)) {
      return res.status(400).json({ mensaje: `estado solo admite: ${ESTADOS.join(', ')}` });
    }

    const membresias = await MembresiaModel.listar();

    // El estado no es una columna, así que no se puede filtrar con WHERE:
    // se calcula para cada fila y recién entonces se filtra.
    return res.json(estado ? membresias.filter((m) => m.estado === estado) : membresias);
  },

  // GET /api/membresias/:id
  async obtener(req, res) {
    const membresia = await MembresiaModel.buscarPorId(Number(req.params.id));
    if (!membresia) {
      return res.status(404).json({ mensaje: 'Membresía no encontrada' });
    }
    return res.json(membresia);
  },

  // GET /api/socios/:id/membresias
  // Historial de un socio: todas sus membresías, la más reciente primero.
  async listarDeSocio(req, res) {
    const socioId = Number(req.params.id);
    if (!(await SocioModel.buscarPorId(socioId))) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }
    return res.json(await MembresiaModel.listarPorSocio(socioId));
  },

  // POST /api/socios/:id/membresias   { tipoMembresiaId, fechaInicio?, precioAcordado? }
  // Se contrata DESDE el socio: la URL dice para quién es la membresía.
  async contratar(req, res) {
    const socioId = Number(req.params.id);
    const socio = await SocioModel.buscarPorId(socioId);
    if (!socio) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }
    if (socio.enPapelera) {
      return res.status(409).json({ mensaje: 'El socio está en la papelera. Restáurelo antes de venderle una membresía' });
    }

    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, CAMPOS_DEL_CONTRATO);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    const { tipoMembresiaId } = cuerpo;
    if (!Number.isInteger(tipoMembresiaId) || tipoMembresiaId <= 0) {
      return res.status(400).json({ mensaje: 'tipoMembresiaId es obligatorio y debe ser un id válido' });
    }
    const plan = await TipoMembresiaModel.buscarPorId(tipoMembresiaId);
    if (!plan) {
      return res.status(400).json({ mensaje: `No existe un plan con id ${tipoMembresiaId}` });
    }
    if (!plan.activo) {
      return res.status(409).json({ mensaje: `El plan "${plan.nombre}" está desactivado y no se puede vender` });
    }

    // Si no se indica, empieza hoy.
    const fechaInicio = cuerpo.fechaInicio ?? hoy();
    if (!esFechaValida(fechaInicio)) {
      return res.status(400).json({ mensaje: 'fechaInicio debe ser una fecha real con el formato YYYY-MM-DD' });
    }

    // Si no se indica, se cobra el precio del plan. Puede ser distinto
    // (un descuento), y por eso se guarda en la membresía: si mañana el
    // plan sube de precio, lo que este socio pagó no cambia.
    const precioAcordado = cuerpo.precioAcordado ?? plan.precioBase;
    if (typeof precioAcordado !== 'number' || precioAcordado < 0) {
      return res.status(400).json({ mensaje: 'precioAcordado debe ser un número mayor o igual a 0' });
    }

    const nueva = await MembresiaModel.crear({
      socioId,
      tipoMembresiaId,
      precioAcordado: Math.round(precioAcordado * 100) / 100,
      fechaInicio,
      fechaFin: calcularFin(fechaInicio, plan.meses),
      usuarioId: req.usuario.id, // queda registrado quién la vendió
    });

    return res.status(201).location(`/api/membresias/${nueva.id}`).json(nueva);
  },

  // POST /api/membresias/:id/congelar
  // Pausa la membresía: mientras está congelada, los días no corren.
  async congelar(req, res) {
    const id = Number(req.params.id);
    const membresia = await MembresiaModel.buscarPorId(id);
    if (!membresia) {
      return res.status(404).json({ mensaje: 'Membresía no encontrada' });
    }
    if (membresia.estado === 'congelada') {
      return res.status(409).json({ mensaje: `La membresía ya está congelada desde el ${membresia.congeladaDesde}` });
    }
    if (membresia.estado === 'vencida') {
      return res.status(409).json({ mensaje: 'Una membresía vencida no se puede congelar' });
    }

    return res.json(await MembresiaModel.congelar(id, hoy()));
  },

  // POST /api/membresias/:id/descongelar
  // Devuelve los días que estuvo pausada: la fecha de fin se corre esa
  // misma cantidad de días.
  async descongelar(req, res) {
    const id = Number(req.params.id);
    const membresia = await MembresiaModel.buscarPorId(id);
    if (!membresia) {
      return res.status(404).json({ mensaje: 'Membresía no encontrada' });
    }
    if (membresia.estado !== 'congelada') {
      return res.status(409).json({ mensaje: 'La membresía no está congelada' });
    }

    const diasCongelada = Math.max(0, diasEntre(membresia.congeladaDesde, hoy()));
    const nuevaFechaFin = sumarDias(membresia.fechaFin, diasCongelada);

    return res.json(await MembresiaModel.descongelar(id, nuevaFechaFin));
  },
};

module.exports = MembresiasController;
