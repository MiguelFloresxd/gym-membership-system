require('dotenv').config();
const express = require('express');
const cors = require('cors');
const db = require('./db');
const { verificarToken, verificarKiosco, verificarEstacion, permitir } = require('./middleware/auth.middleware');
const { rutaNoEncontrada, manejadorErrores } = require('./middleware/errores.middleware');
const authRoutes = require('./routes/auth.routes');
const tareasRoutes = require('./routes/tareas.routes');
const tiposMembresiaRoutes = require('./routes/tipos-membresia.routes');
const sociosRoutes = require('./routes/socios.routes');
const planesPublicosRoutes = require('./routes/planes-publicos.routes');
const membresiasRoutes = require('./routes/membresias.routes');
const pagosRoutes = require('./routes/pagos.routes');
const ingresosRoutes = require('./routes/ingresos.routes');
const reportesRoutes = require('./routes/reportes.routes');
const usuariosRoutes = require('./routes/usuarios.routes');
const documentosRoutes = require('./routes/documentos.routes');
const configuracionRoutes = require('./routes/configuracion.routes');
const estacionRoutes = require('./routes/estacion.routes');
 
const app = express();
const PORT = process.env.PORT || 3000;
 
// 1. Middlewares globales: se aplican a TODAS las peticiones, en este orden.
app.use(cors());          // permite que el frontend (otro puerto) nos llame
app.use(express.json());  // convierte el cuerpo JSON en req.body
 
// 2. Rutas públicas: no piden token.
app.use('/api/auth', authRoutes);
app.use('/api/tareas', tareasRoutes);
app.use('/api/planes-publicos', planesPublicosRoutes); // la portada, sin sesión

// 3. Rutas protegidas: verificarToken corre antes que cualquiera de ellas.
app.use('/api/tipos-membresia', verificarToken, tiposMembresiaRoutes);
app.use('/api/socios', verificarToken, sociosRoutes);
app.use('/api/membresias', verificarToken, membresiasRoutes);
app.use('/api/pagos', verificarToken, pagosRoutes);
// Solo administración: después de verificarToken (quién eres) va
// permitir('admin') (qué puedes hacer). Las demás rutas aceptan a los dos
// roles y, si algo dentro es solo para admin, lo marca su archivo de rutas.
app.use('/api/reportes', verificarToken, permitir('admin'), reportesRoutes);
app.use('/api/usuarios', verificarToken, permitir('admin'), usuariosRoutes);
// Consulta de DNI en RENIEC (a través de ApisPeru): solo el personal.
app.use('/api/documentos', verificarToken, documentosRoutes);

// El check-in NO usa la sesión del personal: usa la credencial del kiosco.
app.use('/api/ingresos', verificarKiosco, ingresosRoutes);

// La estación de ejercicio tampoco: usa su propia credencial.
app.use('/api/estacion', verificarEstacion, estacionRoutes);

// Configuración mezcla una ruta pública con otras protegidas: por eso los
// middlewares van ruta por ruta, dentro de su archivo, y no aquí.
app.use('/api/configuracion', configuracionRoutes);
 
// 4. Si ninguna ruta respondió: 404 en JSON. Luego, el manejador de errores.
app.use(rutaNoEncontrada);
app.use(manejadorErrores);
 
// 5. Arranque. Ahora preparar la base de datos es una operación asíncrona
//    (conectarse a PostgreSQL lleva tiempo), así que el arranque espera a
//    que termine antes de escuchar peticiones.
async function iniciar() {
  await db.inicializar();
 
  app.listen(PORT, () => {
    console.log('Servidor backend corriendo en el puerto ' + PORT);
  });
}
 
// Si la base no responde, el servidor NO arranca y dice por qué. Es
// preferible a arrancar y fallar en la primera petición.
iniciar().catch((error) => {
  console.error('❌ No se pudo iniciar el servidor:', error.message);
  process.exit(1);
});
