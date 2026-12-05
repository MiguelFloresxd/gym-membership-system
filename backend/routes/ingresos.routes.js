const { Router } = require('express');
const IngresosController = require('../controllers/ingresos.controller');

// Cuelga de /api/ingresos (ver server.js), detrás de verificarKiosco: solo
// la acepta la credencial del kiosco. Es la única ruta que usa la pantalla
// de la puerta.
const router = Router();

router.post('/', IngresosController.registrar);

// Reconocimiento facial: el kiosco manda el vector de la cara que ve.
router.post('/rostro', IngresosController.reconocer);
router.get('/rostro/estado', IngresosController.estadoRostros);

module.exports = router;
