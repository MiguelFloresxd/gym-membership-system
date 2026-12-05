const SocioModel = require('../models/socio.model');
const { consultarDni } = require('../services/consulta-dni');

const DocumentosController = {
  // GET /api/documentos/dni/:dni
  // Autocompleta el alta de un socio. Respuestas:
  //   200 encontrado    -> { dni, nombre, paterno, materno, fuente }
  //   400 no son 8 dígitos
  //   409 ese DNI ya es de un socio (no se gasta una consulta externa)
  //   404 RENIEC no lo tiene
  //   503 el servicio no respondió: se escribe a mano
  async consultarDni(req, res) {
    const dni = String(req.params.dni ?? '').trim();
    if (!/^\d{8}$/.test(dni)) {
      return res.status(400).json({ mensaje: 'El DNI debe tener 8 dígitos' });
    }

    // 1. Primero, la base propia: si ya es socio, no hace falta preguntar afuera.
    const socio = await SocioModel.buscarPorDni(dni);
    if (socio) {
      const donde = socio.enPapelera ? ' (está en la papelera)' : '';
      return res.status(409).json({
        mensaje: `El DNI ${dni} ya es de ${socio.nombreCompleto}${donde}`,
        socioId: socio.id,
        enPapelera: socio.enPapelera,
      });
    }

    // 2. El servicio externo.
    const { estado, datos, fuente } = await consultarDni(dni);

    if (estado === 'encontrado') {
      return res.json({ dni, ...datos, fuente });
    }
    if (estado === 'no-encontrado') {
      return res.status(404).json({ mensaje: `No se encontró el DNI ${dni}. Revísalo o escribe los datos a mano` });
    }
    return res.status(503).json({ mensaje: 'No se pudo consultar el DNI en este momento. Escribe los datos a mano' });
  },
};

module.exports = DocumentosController;
