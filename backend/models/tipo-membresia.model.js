const db = require('../db');
 
// La base habla snake_case y cada motor devuelve los tipos a su manera;
// la API responde siempre camelCase y con los mismos tipos de JavaScript.
function aRespuesta(fila) {
  if (!fila) return null;
  return {
    id: fila.id,
    nombre: fila.nombre,
    precioBase: db.aNumero(fila.precio_base),
    meses: fila.meses,
    horarioInicio: db.aHora(fila.horario_inicio),
    horarioFin: db.aHora(fila.horario_fin),
    activo: db.aBooleano(fila.activo),
    creadoEn: db.aFechaTexto(fila.creado_en),
  };
}

// Lo que ve cualquier visitante de la portada: un contrato más chico.
// No se publica "activo" (todos lo están) ni "creadoEn" (dato interno).
function aPublico(fila) {
  const plan = aRespuesta(fila);
  return {
    id: plan.id,
    nombre: plan.nombre,
    precioBase: plan.precioBase,
    meses: plan.meses,
    horarioInicio: plan.horarioInicio,
    horarioFin: plan.horarioFin,
  };
}
 
const TipoMembresiaModel = {
  async listar({ activo } = {}) {
    if (activo === undefined) {
      const filas = await db.consultar('SELECT * FROM tipos_membresia ORDER BY nombre');
      return filas.map(aRespuesta);
    }
    const filas = await db.consultar(
      'SELECT * FROM tipos_membresia WHERE activo = ? ORDER BY nombre',
      [activo]
    );
    return filas.map(aRespuesta);
  },

  // Solo los que se pueden vender, del más barato al más caro: es el orden
  // en que una página de precios los muestra.
  async listarPublicos() {
    const filas = await db.consultar(
      'SELECT * FROM tipos_membresia WHERE activo = ? ORDER BY precio_base, nombre',
      [true]
    );
    return filas.map(aPublico);
  },
 
  async buscarPorId(id) {
    return aRespuesta(await db.unaFila('SELECT * FROM tipos_membresia WHERE id = ?', [id]));
  },
 
  async buscarPorNombre(nombre) {
    return aRespuesta(await db.unaFila('SELECT * FROM tipos_membresia WHERE nombre = ?', [nombre]));
  },
 
  async crear({ nombre, precioBase, meses, horarioInicio, horarioFin }) {
    const fila = await db.unaFila(
      `INSERT INTO tipos_membresia (nombre, precio_base, meses, horario_inicio, horario_fin)
       VALUES (?, ?, ?, ?, ?)
       RETURNING *`,
      [nombre, precioBase, meses, horarioInicio, horarioFin]
    );
    return aRespuesta(fila);
  },
 
  async reemplazar(id, { nombre, precioBase, meses, horarioInicio, horarioFin }) {
    const fila = await db.unaFila(
      `UPDATE tipos_membresia
       SET nombre = ?, precio_base = ?, meses = ?, horario_inicio = ?, horario_fin = ?
       WHERE id = ?
       RETURNING *`,
      [nombre, precioBase, meses, horarioInicio, horarioFin, id]
    );
    return aRespuesta(fila);
  },
 
  async cambiarActivo(id, activo) {
    const fila = await db.unaFila(
      'UPDATE tipos_membresia SET activo = ? WHERE id = ? RETURNING *',
      [activo, id]
    );
    return aRespuesta(fila);
  },
};
 
module.exports = TipoMembresiaModel;
