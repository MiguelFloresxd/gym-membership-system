const { Router } = require('express');
const AuthController = require('../controllers/auth.controller');
const { verificarToken } = require('../middleware/auth.middleware');

const router = Router();

router.post('/login', AuthController.login);
router.get('/perfil', verificarToken, AuthController.perfil);
router.post('/kiosco', verificarToken, AuthController.credencialKiosco);
router.post('/estacion', verificarToken, AuthController.credencialEstacion);

module.exports = router;
