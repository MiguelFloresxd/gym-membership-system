const { Router } = require('express');
const ReportesController = require('../controllers/reportes.controller');

// Cuelgan de /api/reportes (ver server.js), detrás de verificarToken.
// Todas son GET: un reporte solo LEE, nunca cambia nada.
const router = Router();

router.get('/cobros', ReportesController.cobros);
router.get('/membresias', ReportesController.membresias);
router.get('/asistencia', ReportesController.asistencia);
router.get('/asistencia/:fecha', ReportesController.asistenciaDelDia);
router.get('/ventas', ReportesController.ventas);

module.exports = router;
