const TipoMembresiaModel = require('../models/tipo-membresia.model');
const { camposDesconocidos, textoLimpio } = require('../utils/validacion');

const CAMPOS_DEL_PLAN = ['nombre', 'precioBase', 'meses', 'horarioInicio', 'horarioFin'];
const FORMATO_HORA = /^([01]\d|2[0-3]):[0-5]\d$/; // "06:00" ... "23:59"

// POST y PUT reciben el plan COMPLETO, así que comparten la validación.
// Devuelve { error } o { datos } ya normalizados.
function validarPlan(cuerpo) {
  const desconocidos = camposDesconocidos(cuerpo, CAMPOS_DEL_PLAN);
  if (desconocidos.length > 0) {
    return { error: `Campo no permitido: ${desconocidos.join(', ')}` };
  }

  const nombre = textoLimpio(cuerpo.nombre);
  if (!nombre) return { error: 'El nombre es obligatorio' };
  if (nombre.length > 80) return { error: 'El nombre admite como máximo 80 caracteres' };

  const precioBase = cuerpo.precioBase;
  if (typeof precioBase !== 'number' || precioBase < 0) {
    return { error: 'precioBase debe ser un número mayor o igual a 0' };
  }

  const meses = cuerpo.meses;
  if (!Number.isInteger(meses) || meses < 1) {
    return { error: 'meses debe ser un entero de al menos 1' };
  }

  // El horario es opcional: sin horario, el plan vale todo el día.
  const horarioInicio = textoLimpio(cuerpo.horarioInicio);
  const horarioFin = textoLimpio(cuerpo.horarioFin);
  for (const hora of [horarioInicio, horarioFin]) {
    if (hora !== null && !FORMATO_HORA.test(hora)) {
      return { error: `La hora "${hora}" debe tener el formato HH:MM` };
    }
  }
  // Con el formato HH:MM, comparar como texto equivale a comparar horas.
  if (horarioInicio && horarioFin && horarioInicio >= horarioFin) {
    return { error: 'El horario de inicio debe ser anterior al horario de fin' };
  }

  return {
    datos: {
      nombre,
      precioBase: Math.round(precioBase * 100) / 100,
      meses,
      horarioInicio,
      horarioFin,
    },
  };
}

const TiposMembresiaController = {
  // GET /api/tipos-membresia            -> todos
  // GET /api/tipos-membresia?activo=true -> solo los que se pueden vender
  async listar(req, res) {
    const { activo } = req.query;

    if (activo === undefined) {
      return res.json(await TipoMembresiaModel.listar());
    }
    if (activo !== 'true' && activo !== 'false') {
      return res.status(400).json({ mensaje: 'El parámetro activo solo admite true o false' });
    }
    return res.json(await TipoMembresiaModel.listar({ activo: activo === 'true' }));
  },

  // GET /api/planes-publicos (SIN token: la usa la portada)
  // Mismo modelo, otro contrato: solo planes activos y sin datos internos.
  async listarPublicos(req, res) {
    return res.json(await TipoMembresiaModel.listarPublicos());
  },

  // GET /api/tipos-membresia/:id
  async obtener(req, res) {
    const tipo = await TipoMembresiaModel.buscarPorId(Number(req.params.id));
    if (!tipo) {
      return res.status(404).json({ mensaje: 'Tipo de membresía no encontrado' });
    }
    return res.json(tipo);
  },

  // POST /api/tipos-membresia
  async crear(req, res) {
    const { error, datos } = validarPlan(req.body ?? {});
    if (error) return res.status(400).json({ mensaje: error });

    if (await TipoMembresiaModel.buscarPorNombre(datos.nombre)) {
      return res.status(409).json({ mensaje: `Ya existe un tipo de membresía llamado "${datos.nombre}"` });
    }

    const nuevo = await TipoMembresiaModel.crear(datos);
    // 201 + Location: además del recurso creado, se informa en qué
    // dirección se lo puede volver a consultar.
    return res.status(201).location(`${req.baseUrl}/${nuevo.id}`).json(nuevo);
  },

  // PUT /api/tipos-membresia/:id
  // Reemplaza el plan completo. Un campo que no se envía NO se conserva:
  // si falta horarioInicio, el plan queda sin horario. Esa es la diferencia
  // con PATCH.
  async reemplazar(req, res) {
    const id = Number(req.params.id);
    if (!(await TipoMembresiaModel.buscarPorId(id))) {
      return res.status(404).json({ mensaje: 'Tipo de membresía no encontrado' });
    }

    const { error, datos } = validarPlan(req.body ?? {});
    if (error) return res.status(400).json({ mensaje: error });

    // El nombre tiene que ser único, pero el plan no puede chocar consigo
    // mismo: renombrar "VIP" a "VIP" es válido.
    const conEseNombre = await TipoMembresiaModel.buscarPorNombre(datos.nombre);
    if (conEseNombre && conEseNombre.id !== id) {
      return res.status(409).json({ mensaje: `Ya existe un tipo de membresía llamado "${datos.nombre}"` });
    }

    // Cambiar precio o meses aquí no altera las membresías ya vendidas:
    // cada una guardará su propio precio y fechas al contratarse.
    return res.json(await TipoMembresiaModel.reemplazar(id, datos));
  },

  // PATCH /api/tipos-membresia/:id   { "activo": false }
  // Activar o desactivar es una operación distinta de editar el plan, y
  // es la única modificación parcial que tiene sentido aquí.
  async cambiarActivo(req, res) {
    const id = Number(req.params.id);
    if (!(await TipoMembresiaModel.buscarPorId(id))) {
      return res.status(404).json({ mensaje: 'Tipo de membresía no encontrado' });
    }

    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, ['activo']);
    if (desconocidos.length > 0) {
      return res.status(400).json({
        mensaje: `Con PATCH solo se cambia "activo". Para editar ${desconocidos.join(', ')} use PUT con el plan completo`,
      });
    }
    if (typeof cuerpo.activo !== 'boolean') {
      return res.status(400).json({ mensaje: 'activo debe ser true o false' });
    }

    return res.json(await TipoMembresiaModel.cambiarActivo(id, cuerpo.activo));
  },

  // DELETE /api/tipos-membresia/:id
  // Se responde a propósito en vez de dejar que Express devuelva 404:
  // la ruta existe, lo que no existe es la operación.
  eliminarNoPermitido(req, res) {
    return res
      .status(405)
      .set('Allow', 'GET, PUT, PATCH')
      .json({ mensaje: 'Los tipos de membresía no se eliminan: se desactivan con PATCH { "activo": false }' });
  },
};

module.exports = TiposMembresiaController;
