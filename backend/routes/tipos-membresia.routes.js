const { Router } = require('express');
const TiposMembresiaController = require('../controllers/tipos-membresia.controller');
const { validarId } = require('../middleware/validar-id.middleware');
const { permitir } = require('../middleware/auth.middleware');

// Todas estas rutas cuelgan de /api/tipos-membresia (ver server.js) y
// ya pasaron por verificarToken antes de llegar aquí.
const router = Router();

// Leer el catálogo: los dos roles (recepción lo necesita para vender).
router.get('/', TiposMembresiaController.listar);
router.get('/:id', validarId, TiposMembresiaController.obtener);

// Crear, cambiar precios o desactivar un plan: solo administración.
router.post('/', permitir('admin'), TiposMembresiaController.crear);
router.put('/:id', validarId, permitir('admin'), TiposMembresiaController.reemplazar);
router.patch('/:id', validarId, permitir('admin'), TiposMembresiaController.cambiarActivo);
router.delete('/:id', validarId, TiposMembresiaController.eliminarNoPermitido);

module.exports = router;
