const { Router } = require('express');
const UsuariosController = require('../controllers/usuarios.controller');
const { validarId } = require('../middleware/validar-id.middleware');

// Cuelgan de /api/usuarios (ver server.js), detrás de verificarToken y de
// permitir('admin'): solo un administrador maneja usuarios.
const router = Router();

router.get('/', UsuariosController.listar);
router.get('/:id', validarId, UsuariosController.obtener);
router.post('/', UsuariosController.crear);
router.patch('/:id', validarId, UsuariosController.actualizar);
router.delete('/:id', validarId, UsuariosController.eliminarNoPermitido);

// Acciones: cada una con su propia dirección, como congelar o restaurar.
router.post('/:id/desactivar', validarId, UsuariosController.desactivar);
router.post('/:id/activar', validarId, UsuariosController.activar);
router.post('/:id/password', validarId, UsuariosController.cambiarPassword);

module.exports = router;
