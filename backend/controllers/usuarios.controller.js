const bcrypt = require('bcryptjs');
const UsuarioModel = require('../models/usuario.model');
const { camposDesconocidos, textoLimpio } = require('../utils/validacion');

const ROLES = ['admin', 'recepcion'];
const LONGITUD_MINIMA_PASSWORD = 8; // la misma regla al crear y al cambiarla
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CAMPOS_AL_CREAR = ['nombre', 'email', 'rol', 'password'];
const CAMPOS_AL_EDITAR = ['nombre', 'email', 'rol']; // ni password ni activo: tienen su acción

// Revisa nombre, email y rol. Devuelve { datos } o { error }.
function validarDatos(cuerpo) {
  const nombre = textoLimpio(cuerpo.nombre);
  const email = textoLimpio(cuerpo.email)?.toLowerCase() ?? null; // el email se guarda en minúsculas
  const rol = cuerpo.rol;

  if (!nombre) return { error: 'El nombre es obligatorio' };
  if (nombre.length > 80) return { error: 'El nombre no puede pasar de 80 caracteres' };
  if (!email || !EMAIL_VALIDO.test(email)) return { error: 'El email no es válido' };
  if (!ROLES.includes(rol)) return { error: `El rol debe ser uno de: ${ROLES.join(', ')}` };

  return { datos: { nombre, email, rol } };
}

function validarPassword(password) {
  if (typeof password !== 'string' || password.length < LONGITUD_MINIMA_PASSWORD) {
    return `La contraseña debe tener al menos ${LONGITUD_MINIMA_PASSWORD} caracteres`;
  }
  return null;
}

const UsuariosController = {
  // GET /api/usuarios
  async listar(req, res) {
    return res.json(await UsuarioModel.listar());
  },

  // GET /api/usuarios/:id
  async obtener(req, res) {
    const usuario = await UsuarioModel.buscarPorId(Number(req.params.id));
    if (!usuario) return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    return res.json(usuario);
  },

  // POST /api/usuarios   { nombre, email, rol, password }
  async crear(req, res) {
    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, CAMPOS_AL_CREAR);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    const { datos, error } = validarDatos(cuerpo);
    if (error) return res.status(400).json({ mensaje: error });

    const errorPassword = validarPassword(cuerpo.password);
    if (errorPassword) return res.status(400).json({ mensaje: errorPassword });

    if (await UsuarioModel.emailEnUso(datos.email)) {
      return res.status(409).json({ mensaje: `Ya existe un usuario con el email ${datos.email}` });
    }

    // La contraseña llega en texto plano y se guarda SOLO cifrada (bcrypt).
    // El texto original no se guarda en ningún lado.
    const passwordHash = bcrypt.hashSync(cuerpo.password, 10);
    const nuevo = await UsuarioModel.crear({ ...datos, passwordHash });
    res.location(`/api/usuarios/${nuevo.id}`);
    return res.status(201).json(nuevo);
  },

  // PATCH /api/usuarios/:id   { nombre?, email?, rol? }
  async actualizar(req, res) {
    const id = Number(req.params.id);
    const actual = await UsuarioModel.buscarPorId(id);
    if (!actual) return res.status(404).json({ mensaje: 'Usuario no encontrado' });

    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, CAMPOS_AL_EDITAR);
    if (desconocidos.length > 0) {
      const pista = desconocidos.includes('password') ? ' (la contraseña se cambia con POST /api/usuarios/:id/password)' : '';
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}${pista}` });
    }

    // PATCH: lo que no llega se conserva.
    const { datos, error } = validarDatos({ ...actual, ...cuerpo });
    if (error) return res.status(400).json({ mensaje: error });

    if (await UsuarioModel.emailEnUso(datos.email, id)) {
      return res.status(409).json({ mensaje: `Ya existe otro usuario con el email ${datos.email}` });
    }

    // Quitarle el rol al último administrador activo dejaría al gimnasio sin
    // nadie que pueda manejar usuarios, planes ni precios, y sin forma de
    // arreglarlo desde el propio sistema.
    if (actual.rol === 'admin' && datos.rol !== 'admin' && actual.activo
        && (await UsuarioModel.contarAdministradoresActivos()) <= 1) {
      return res.status(409).json({
        mensaje: 'Es el único administrador activo: no se le puede quitar el rol. Crea o activa otro administrador primero.',
      });
    }

    return res.json(await UsuarioModel.actualizar(id, datos));
  },

  // POST /api/usuarios/:id/desactivar
  async desactivar(req, res) {
    const id = Number(req.params.id);
    const usuario = await UsuarioModel.buscarPorId(id);
    if (!usuario) return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    if (!usuario.activo) return res.status(409).json({ mensaje: 'El usuario ya está desactivado' });

    // Desactivarse a uno mismo cerraría la sesión en el acto, sin vuelta atrás.
    if (id === req.usuario.id) {
      return res.status(409).json({ mensaje: 'No puedes desactivar tu propio usuario mientras lo estás usando' });
    }

    // La misma protección que al quitar el rol, por el otro camino:
    // desactivar al último administrador deja al gimnasio igual de bloqueado.
    if (usuario.rol === 'admin' && (await UsuarioModel.contarAdministradoresActivos()) <= 1) {
      return res.status(409).json({
        mensaje: 'Es el único administrador activo: no se puede desactivar. Crea o activa otro administrador primero.',
      });
    }

    return res.json(await UsuarioModel.cambiarActivo(id, false));
  },

  // POST /api/usuarios/:id/activar
  async activar(req, res) {
    const id = Number(req.params.id);
    const usuario = await UsuarioModel.buscarPorId(id);
    if (!usuario) return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    if (usuario.activo) return res.status(409).json({ mensaje: 'El usuario ya está activo' });

    return res.json(await UsuarioModel.cambiarActivo(id, true));
  },

  // POST /api/usuarios/:id/password   { password }
  // El administrador pone una contraseña nueva (por ejemplo, porque la
  // olvidaron). 204: no hay nada que devolver.
  async cambiarPassword(req, res) {
    const id = Number(req.params.id);
    const usuario = await UsuarioModel.buscarPorId(id);
    if (!usuario) return res.status(404).json({ mensaje: 'Usuario no encontrado' });

    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, ['password']);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    const errorPassword = validarPassword(cuerpo.password);
    if (errorPassword) return res.status(400).json({ mensaje: errorPassword });

    await UsuarioModel.cambiarPassword(id, bcrypt.hashSync(cuerpo.password, 10));
    return res.status(204).end();
  },

  // DELETE /api/usuarios/:id -> 405
  // Un usuario no se borra: sus ventas e ingresos lo siguen nombrando.
  eliminarNoPermitido(req, res) {
    res.set('Allow', 'GET, PATCH');
    return res.status(405).json({ mensaje: 'Un usuario no se borra: se desactiva (POST /api/usuarios/:id/desactivar)' });
  },
};

module.exports = UsuariosController;
