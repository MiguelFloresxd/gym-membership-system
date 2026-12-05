const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const UsuarioModel = require('../models/usuario.model');
const { JWT_SECRET, KIOSCO_SECRET } = require('../middleware/auth.middleware');

// Recepción trabaja con el sistema toda la jornada: una sesión de 2 horas
// la obligaba a volver a entrar varias veces al día. 24 horas cubre un
// turno completo y obliga a renovar la sesión una vez al día.
const EXPIRACION_TOKEN = '24h';

function firmarToken(usuario) {
  return jwt.sign(
    {
      sub: usuario.id,
      nombre: usuario.nombre,
      email: usuario.email,
      rol: usuario.rol,
    },
    JWT_SECRET,
    { expiresIn: EXPIRACION_TOKEN }
  );
}

const AuthController = {
  async login(req, res) {
    const { email, password } = req.body ?? {};

    if (!email || !password) {
      return res.status(400).json({ mensaje: 'Email y contraseña son obligatorios' });
    }

    const usuario = await UsuarioModel.buscarParaLogin(email.trim().toLowerCase());
    if (!usuario) {
      return res.status(401).json({ mensaje: 'Credenciales inválidas' });
    }

    const passwordValida = bcrypt.compareSync(password, usuario.password_hash);
    if (!passwordValida) {
      return res.status(401).json({ mensaje: 'Credenciales inválidas' });
    }

    // Se revisa DESPUÉS de la contraseña: así solo quien la conoce se entera
    // de que el usuario existe y está desactivado.
    if (!db.aBooleano(usuario.activo)) {
      return res.status(403).json({ mensaje: 'Tu usuario está desactivado. Habla con el administrador.' });
    }

    const token = firmarToken(usuario);

    return res.json({
      token,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email,
        rol: usuario.rol,
      },
    });
  },

  // POST /api/auth/kiosco  (con la sesión del personal)
  //
  // Entrega la credencial con la que trabaja la pestaña del kiosco. Es
  // distinta de la sesión del personal en tres cosas:
  //  - solo sirve para registrar ingresos (verificarKiosco);
  //  - no vence: el kiosco queda encendido todo el día, todos los días;
  //  - se firma con KIOSCO_SECRET, así que se revoca sin tocar las sesiones.
  // Lo abre quien esté en el mostrador: administrador o recepción.
  async credencialKiosco(req, res) {
    // sub = quién lo abrió: queda en cada ingreso que registre este kiosco.
    const token = jwt.sign({ rol: 'kiosco', sub: req.usuario.sub }, KIOSCO_SECRET);
    return res.status(201).json({ token });
  },

  // POST /api/auth/estacion  (con la sesión del personal)
  // Igual que la del kiosco, pero para la estación de ejercicio: solo puede
  // reconocer a un socio y guardar sus series (verificarEstacion).
  async credencialEstacion(req, res) {
    const token = jwt.sign({ rol: 'estacion', sub: req.usuario.sub }, KIOSCO_SECRET);
    return res.status(201).json({ token });
  },

  async perfil(req, res) {
    const usuario = await UsuarioModel.buscarPorId(req.usuario.sub);
    if (!usuario) {
      return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    }
    return res.json({ usuario });
  },
};

module.exports = AuthController;
