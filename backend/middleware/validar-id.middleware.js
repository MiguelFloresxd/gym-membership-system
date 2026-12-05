// Se coloca delante de toda ruta que reciba ":id". Si el id no es un
// entero positivo ("abc", "-3", "1.5") corta aquí con 400, y ningún
// controlador tiene que volver a comprobarlo.
function validarId(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ mensaje: `El id "${req.params.id}" no es válido` });
  }
  next();
}

module.exports = { validarId };
