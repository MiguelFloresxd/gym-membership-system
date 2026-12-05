const { Router } = require('express');
const MembresiasController = require('../controllers/membresias.controller');
const PagosController = require('../controllers/pagos.controller');
const { validarId } = require('../middleware/validar-id.middleware');

// Cuelgan de /api/membresias (ver server.js), detrás de verificarToken.
// La CONTRATACIÓN no está aquí: está en socios.routes.js, porque se
// contrata para un socio (POST /api/socios/:id/membresias).
const router = Router();

router.get('/', MembresiasController.listar);
router.get('/:id', validarId, MembresiasController.obtener);

// Congelar y descongelar son ACCIONES, como restaurar un socio: van con
// POST a una dirección propia, no con PATCH sobre un campo.
router.post('/:id/congelar', validarId, MembresiasController.congelar);
router.post('/:id/descongelar', validarId, MembresiasController.descongelar);

// Pagos de UNA membresía.
router.get('/:id/pagos', validarId, PagosController.listarDeMembresia);
router.post('/:id/pagos', validarId, PagosController.registrar);

module.exports = router;
