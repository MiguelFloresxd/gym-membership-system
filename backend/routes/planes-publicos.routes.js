const { Router } = require('express');
const TiposMembresiaController = require('../controllers/tipos-membresia.controller');

// Ruta PÚBLICA (ver server.js): la usa la portada, que la ve cualquier
// visitante sin iniciar sesión. Solo lectura y solo planes activos.
const router = Router();

router.get('/', TiposMembresiaController.listarPublicos);

module.exports = router;
