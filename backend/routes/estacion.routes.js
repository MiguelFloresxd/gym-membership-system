const { Router } = require('express');
const EstacionController = require('../controllers/estacion.controller');

// Cuelga de /api/estacion (ver server.js), detrás de verificarEstacion: solo
// la acepta la credencial de la estación de ejercicio.
const router = Router();

router.post('/identificar', EstacionController.identificar);
router.post('/sesiones', EstacionController.guardarSesion);

module.exports = router;
