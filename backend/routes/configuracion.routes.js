const { Router } = require('express');
const ConfiguracionController = require('../controllers/configuracion.controller');
const { verificarToken, permitir } = require('../middleware/auth.middleware');

// Cuelga de /api/configuracion (ver server.js). Aquí cada ruta lleva sus
// propios middlewares, porque las tres piden cosas distintas:
//   /publica -> cualquiera (la portada, sin sesión)
//   GET /    -> cualquier usuario con sesión (recepción también la lee)
//   PATCH /  -> solo el administrador
// No hay POST ni DELETE: la configuración es una sola fila que se edita.
const router = Router();

router.get('/publica', ConfiguracionController.publica);
router.get('/', verificarToken, ConfiguracionController.obtener);
router.patch('/', verificarToken, permitir('admin'), ConfiguracionController.actualizar);

module.exports = router;
