const SocioModel = require('../models/socio.model');
const RostroModel = require('../models/rostro.model');
const ConfiguracionModel = require('../models/configuracion.model');
const { SesionEjercicioModel, EJERCICIOS } = require('../models/sesion-ejercicio.model');
const { normalizar, esVectorValido } = require('../utils/similitud');
const { camposDesconocidos } = require('../utils/validacion');

// Lo único que la estación necesita saber del socio: con quién habla.
const quien = (socio) => ({ id: socio.id, nombre: socio.nombre, nombreCompleto: socio.nombreCompleto });

const esEntero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

const EstacionController = {
  // POST /api/estacion/identificar   { "vector": [128] }  o  { "dni": "45871236" }
  // El socio «inicia sesión» en la estación con su cara (o con su DNI).
  // No registra ningún ingreso: solo dice quién es, para guardar sus series.
  async identificar(req, res) {
    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, ['vector', 'dni']);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    if (cuerpo.vector !== undefined) {
      if (!esVectorValido(cuerpo.vector)) {
        return res.status(400).json({ mensaje: 'El vector debe tener 128 números' });
      }
      const { umbralRostro } = await ConfiguracionModel.obtener();
      const mejor = await RostroModel.masParecido(normalizar(cuerpo.vector));
      if (mejor.parecido < umbralRostro) {
        return res.status(404).json({ mensaje: 'No te reconocimos. Escribe tu DNI.', parecido: mejor.parecido });
      }
      // todos() ya excluye la papelera.
      const socio = await SocioModel.buscarPorId(mejor.socioId);
      return res.json({ socio: quien(socio), via: 'rostro', parecido: mejor.parecido });
    }

    const dni = typeof cuerpo.dni === 'string' ? cuerpo.dni.trim() : '';
    if (!/^\d{8}$/.test(dni)) {
      return res.status(400).json({ mensaje: 'Manda tu vector facial o un DNI de 8 dígitos' });
    }
    const socio = await SocioModel.buscarPorDni(dni);
    if (!socio || socio.enPapelera) {
      return res.status(404).json({ mensaje: 'No hay un socio con ese DNI' });
    }
    return res.json({ socio: quien(socio), via: 'dni' });
  },

  // POST /api/estacion/sesiones
  // { "socioId": 1, "series": [{ "ejercicio": "sentadilla", "repeticiones": 12, "correctas": 10, "segundos": 48 }] }
  async guardarSesion(req, res) {
    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, ['socioId', 'series']);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }
    if (!Number.isInteger(cuerpo.socioId)) {
      return res.status(400).json({ mensaje: 'socioId es obligatorio' });
    }
    if (!Array.isArray(cuerpo.series) || cuerpo.series.length < 1 || cuerpo.series.length > 50) {
      return res.status(400).json({ mensaje: 'Manda de 1 a 50 series' });
    }

    for (const [i, s] of cuerpo.series.entries()) {
      const n = i + 1;
      if (typeof s !== 'object' || s === null) return res.status(400).json({ mensaje: `La serie ${n} no es válida` });
      const extra = camposDesconocidos(s, ['ejercicio', 'repeticiones', 'correctas', 'segundos']);
      if (extra.length > 0) return res.status(400).json({ mensaje: `Serie ${n}: campo no permitido: ${extra.join(', ')}` });
      if (!EJERCICIOS.includes(s.ejercicio)) {
        return res.status(400).json({ mensaje: `Serie ${n}: el ejercicio debe ser ${EJERCICIOS.join(', ')}` });
      }
      if (!esEntero(s.repeticiones, 1, 500)) return res.status(400).json({ mensaje: `Serie ${n}: repeticiones debe ser un entero de 1 a 500` });
      if (!esEntero(s.correctas, 0, s.repeticiones)) {
        return res.status(400).json({ mensaje: `Serie ${n}: correctas debe ir de 0 a ${s.repeticiones}` });
      }
      if (!esEntero(s.segundos, 1, 3600)) return res.status(400).json({ mensaje: `Serie ${n}: segundos debe ser un entero de 1 a 3600` });
    }

    const socio = await SocioModel.buscarPorId(cuerpo.socioId);
    if (!socio) return res.status(404).json({ mensaje: 'Socio no encontrado' });
    if (socio.enPapelera) return res.status(409).json({ mensaje: 'El socio está en la papelera' });

    // usuarioId: quien abrió la estación (como el kiosco con los ingresos).
    const sesion = await SesionEjercicioModel.crear({ socioId: socio.id, usuarioId: req.estacion.sub, series: cuerpo.series });
    return res.status(201).json(sesion);
  },
};

module.exports = EstacionController;
