const { Router } = require('express');
const SociosController = require('../controllers/socios.controller');
const MembresiasController = require('../controllers/membresias.controller');
const FichasMedicasController = require('../controllers/fichas-medicas.controller');
const IngresosController = require('../controllers/ingresos.controller');
const RostrosController = require('../controllers/rostros.controller');
const { validarId } = require('../middleware/validar-id.middleware');

// Todas estas rutas cuelgan de /api/socios (ver server.js) y ya pasaron
// por verificarToken antes de llegar aquí.
const router = Router();

router.get('/', SociosController.listar);
router.get('/:id', validarId, SociosController.obtener);
router.post('/', SociosController.crear);
router.patch('/:id', validarId, SociosController.actualizar);
router.delete('/:id', validarId, SociosController.eliminar);
router.post('/:id/restaurar', validarId, SociosController.restaurar);

// Membresías de UN socio: la ruta anidada dice de quién son.
router.get('/:id/membresias', validarId, MembresiasController.listarDeSocio);
router.post('/:id/membresias', validarId, MembresiasController.contratar);

// Ficha médica y protocolo de emergencia de UN socio.
router.get('/:id/ficha-medica', validarId, FichasMedicasController.obtener);
router.put('/:id/ficha-medica', validarId, FichasMedicasController.guardar);

// Historial de ingresos de UN socio (permitidos y denegados).
router.get('/:id/ingresos', validarId, IngresosController.listarDeSocio);

// La ficha: datos, membresía actual, deuda y asistencia en UNA respuesta.
router.get('/:id/ficha', validarId, SociosController.ficha);

// El rostro del socio: registrar (o volver a registrar) y borrar.
// Pide la sesión del personal: la credencial del kiosco recibe 403.
router.post('/:id/rostro', validarId, RostrosController.registrar);
router.delete('/:id/rostro', validarId, RostrosController.borrar);

module.exports = router;
