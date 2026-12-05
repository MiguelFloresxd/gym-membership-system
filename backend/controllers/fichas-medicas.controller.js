const FichaMedicaModel = require('../models/ficha-medica.model');
const SocioModel = require('../models/socio.model');
const { camposDesconocidos, textoLimpio } = require('../utils/validacion');
const { calcularEstadoAptitud } = require('../utils/evaluacion-salud');

const CAMPOS_PERMITIDOS = [
  'dolorPecho',
  'problemaCardiaco',
  'mareosDesmayos',
  'cirugiaReciente',
  'hipertension',
  'problemaArticular',
  'grupoSanguineo',
  'alergias',
  'condicionesMedicas',
  'medicamentos',
  'contactoEmergenciaNombre',
  'contactoEmergenciaTelefono',
  'contactoEmergenciaParentesco',
  'estadoAptitud', // opcional en req.body, el backend lo recalcula de forma garantizada
  'observaciones',
];

const GRUPOS_SANGUINEOS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'desconocido'];

const FichasMedicasController = {
  // GET /api/socios/:id/ficha-medica
  async obtener(req, res) {
    const socioId = Number(req.params.id);
    const socio = await SocioModel.buscarPorId(socioId);
    if (!socio) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }

    const ficha = await FichaMedicaModel.buscarPorSocioId(socioId);
    return res.json(ficha);
  },

  // PUT /api/socios/:id/ficha-medica
  async guardar(req, res) {
    const socioId = Number(req.params.id);
    const socio = await SocioModel.buscarPorId(socioId);
    if (!socio) {
      return res.status(404).json({ mensaje: 'Socio no encontrado' });
    }

    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, CAMPOS_PERMITIDOS);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    const contactoEmergenciaNombre = textoLimpio(cuerpo.contactoEmergenciaNombre);
    if (!contactoEmergenciaNombre) {
      return res.status(400).json({ mensaje: 'El nombre del contacto de emergencia es obligatorio' });
    }
    if (contactoEmergenciaNombre.length > 100) {
      return res.status(400).json({ mensaje: 'El nombre del contacto admite como máximo 100 caracteres' });
    }

    const contactoEmergenciaTelefono = textoLimpio(cuerpo.contactoEmergenciaTelefono);
    if (!contactoEmergenciaTelefono) {
      return res.status(400).json({ mensaje: 'El teléfono del contacto de emergencia es obligatorio' });
    }
    if (contactoEmergenciaTelefono.length > 30) {
      return res.status(400).json({ mensaje: 'El teléfono de contacto admite como máximo 30 caracteres' });
    }

    const grupoSanguineo = textoLimpio(cuerpo.grupoSanguineo);
    if (grupoSanguineo && !GRUPOS_SANGUINEOS.includes(grupoSanguineo)) {
      return res.status(400).json({ mensaje: `grupoSanguineo solo admite: ${GRUPOS_SANGUINEOS.join(', ')}` });
    }

    // CÁLCULO AUTOMÁTICO DE LA APTITUD FÍSICA:
    // El servidor evalúa el cuestionario clínico y antecedentes sin depender
    // de una selección manual.
    const estadoAptitud = calcularEstadoAptitud({
      dolorPecho: cuerpo.dolorPecho,
      problemaCardiaco: cuerpo.problemaCardiaco,
      mareosDesmayos: cuerpo.mareosDesmayos,
      cirugiaReciente: cuerpo.cirugiaReciente,
      hipertension: cuerpo.hipertension,
      problemaArticular: cuerpo.problemaArticular,
      condicionesMedicas: textoLimpio(cuerpo.condicionesMedicas),
      medicamentos: textoLimpio(cuerpo.medicamentos),
    });

    const ficha = await FichaMedicaModel.guardar(socioId, {
      dolorPecho: Boolean(cuerpo.dolorPecho),
      problemaCardiaco: Boolean(cuerpo.problemaCardiaco),
      mareosDesmayos: Boolean(cuerpo.mareosDesmayos),
      cirugiaReciente: Boolean(cuerpo.cirugiaReciente),
      hipertension: Boolean(cuerpo.hipertension),
      problemaArticular: Boolean(cuerpo.problemaArticular),
      grupoSanguineo,
      alergias: textoLimpio(cuerpo.alergias),
      condicionesMedicas: textoLimpio(cuerpo.condicionesMedicas),
      medicamentos: textoLimpio(cuerpo.medicamentos),
      contactoEmergenciaNombre,
      contactoEmergenciaTelefono,
      contactoEmergenciaParentesco: textoLimpio(cuerpo.contactoEmergenciaParentesco),
      estadoAptitud,
      observaciones: textoLimpio(cuerpo.observaciones),
    });

    return res.status(200).json(ficha);
  },
};

module.exports = FichasMedicasController;
