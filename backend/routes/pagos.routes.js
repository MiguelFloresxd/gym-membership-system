const { Router } = require('express');
const PagosController = require('../controllers/pagos.controller');
const { validarId } = require('../middleware/validar-id.middleware');
const { permitir } = require('../middleware/auth.middleware');

// Cuelga de /api/pagos (ver server.js), detrás de verificarToken.
// Registrar y listar están en membresias.routes.js, porque un pago
// siempre pertenece a una membresía. Aquí queda lo que se hace sobre
// UN pago ya existente.
const router = Router();

// Borrar un pago es definitivo: lo hace administración. Recepción cobra,
// pero no puede borrar lo que cobró (si se equivoca, avisa al administrador).
router.delete('/:id', validarId, permitir('admin'), PagosController.eliminar);

module.exports = router;
