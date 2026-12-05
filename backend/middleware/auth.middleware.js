const jwt = require('jsonwebtoken');
const db = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'cambia-este-secreto-en-produccion';

// La credencial del kiosco se firma con OTRA clave. Así:
//  - verificarToken la rechaza en todas las rutas del personal (la firma no
//    coincide), sin tener que revisar permisos ruta por ruta;
//  - para invalidar todos los kioscos de golpe basta con cambiar
//    KIOSCO_SECRET en .env y reiniciar: el personal no pierde su sesión.
const KIOSCO_SECRET = process.env.KIOSCO_SECRET || 'cambia-este-secreto-del-kiosco';

// Cómo se muestra cada rol en los mensajes de error.
const NOMBRE_ROL = { admin: 'Administrador', recepcion: 'Recepción' };

function leerToken(req) {
  const authHeader = req.headers['authorization'];
  return authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
}

// Sesión del PERSONAL (login con email y contraseña).
//
// El token dice QUIÉN eres; la base dice QUÉ puedes hacer HOY. El token dura
// 24 horas: si a media jornada el administrador desactiva a alguien o le
// cambia el rol, el token viejo seguiría diciendo lo de la mañana. Por eso,
// después de comprobar la firma, se lee el usuario de la base en cada
// petición y se usan su rol y su estado actuales, no los del token.
async function verificarToken(req, res, next) {
  const token = leerToken(req);
  if (!token) {
    return res.status(401).json({ mensaje: 'Token no proporcionado' });
  }

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return res.status(403).json({ mensaje: 'Token inválido o expirado' });
  }

  const usuario = await db.unaFila('SELECT id, nombre, email, rol, activo FROM usuarios WHERE id = ?', [payload.sub]);
  if (!usuario || !db.aBooleano(usuario.activo)) {
    // 401: el frontend cierra la sesión y vuelve al login.
    return res.status(401).json({ mensaje: 'Tu usuario fue desactivado. Habla con el administrador.' });
  }

  // sub se mantiene porque otras partes ya lo usan (credencial del kiosco).
  req.usuario = { sub: usuario.id, id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol };
  next();
}

// Va DESPUÉS de verificarToken: para entonces req.usuario ya trae el rol
// actual. Uso: permitir('admin')  ·  permitir('admin', 'recepcion').
// 403 = "sé quién eres, pero esto no te toca" (401 sería "no sé quién eres").
function permitir(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.usuario.rol)) {
      return res.status(403).json({
        mensaje: `Tu rol (${NOMBRE_ROL[req.usuario.rol] ?? req.usuario.rol}) no tiene permiso para esta acción`,
      });
    }
    next();
  };
}

// Credencial del KIOSCO: solo sirve en /api/ingresos.
function verificarKiosco(req, res, next) {
  const token = leerToken(req);
  if (!token) {
    return res.status(401).json({ mensaje: 'Falta la credencial del kiosco' });
  }

  try {
    const payload = jwt.verify(token, KIOSCO_SECRET);
    if (payload.rol !== 'kiosco') throw new Error('rol');
    req.kiosco = payload; // { rol: 'kiosco', sub: id de quien lo abrió }
    next();
  } catch (error) {
    return res.status(403).json({ mensaje: 'Esta ruta solo acepta la credencial del kiosco' });
  }
}

// Credencial de la ESTACIÓN de ejercicio: solo sirve en /api/estacion.
// Misma clave que el kiosco (se revocan juntas), pero otro rol: la del
// kiosco no entra aquí y la de la estación no registra ingresos.
function verificarEstacion(req, res, next) {
  const token = leerToken(req);
  if (!token) {
    return res.status(401).json({ mensaje: 'Falta la credencial de la estación' });
  }

  try {
    const payload = jwt.verify(token, KIOSCO_SECRET);
    if (payload.rol !== 'estacion') throw new Error('rol');
    req.estacion = payload; // { rol: 'estacion', sub: id de quien la abrió }
    next();
  } catch (error) {
    return res.status(403).json({ mensaje: 'Esta ruta solo acepta la credencial de la estación' });
  }
}

module.exports = { verificarToken, verificarKiosco, verificarEstacion, permitir, JWT_SECRET, KIOSCO_SECRET };
