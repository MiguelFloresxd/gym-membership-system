// Va DESPUÉS de todas las rutas: solo se ejecuta si ninguna respondió.
// Sin él, Express contesta un HTML "Cannot GET /api/...", que un cliente
// que espera JSON no sabe leer.
function rutaNoEncontrada(req, res) {
  res.status(404).json({ mensaje: `No existe la ruta ${req.method} ${req.originalUrl}` });
}

// Un middleware de errores se reconoce por tener CUATRO parámetros.
// Express lo llama cuando algo lanzó una excepción en el camino.
function manejadorErrores(err, req, res, next) {
  // express.json() no pudo leer el cuerpo: JSON mal escrito.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ mensaje: 'El cuerpo de la petición no es un JSON válido' });
  }

  // Cualquier otra cosa es un error nuestro, no del cliente. El detalle va
  // a la consola del servidor y NO a la respuesta: no se le muestra a
  // quien llama la estructura interna del sistema.
  console.error(err);
  res.status(500).json({ mensaje: 'Error interno del servidor' });
}

module.exports = { rutaNoEncontrada, manejadorErrores };
