const { Router } = require('express');
const DocumentosController = require('../controllers/documentos.controller');

// Cuelga de /api/documentos (ver server.js), detrás de verificarToken: solo
// el personal consulta DNIs. Cada consulta real gasta del plan de ApisPeru.
const router = Router();

router.get('/dni/:dni', DocumentosController.consultarDni);

module.exports = router;
