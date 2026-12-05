const ConfiguracionModel = require('../models/configuracion.model');
const { camposDesconocidos, textoLimpio } = require('../utils/validacion');
const { rucValido } = require('../utils/ruc');

const CAMPOS = ['nombreGimnasio', 'domicilio', 'telefono', 'ruc', 'diasAviso', 'minutosEspera', 'umbralRostro'];

// Los mismos topes que el CHECK de la tabla, aquí para dar un mensaje claro
// (la base respondería con un error genérico).
const LIMITES = {
  diasAviso: { min: 0, max: 60, nombre: 'Los días de aviso' },
  minutosEspera: { min: 0, max: 240, nombre: 'Los minutos de espera' },
};

// Revisa SOLO los campos que llegaron (es un PATCH). Devuelve { cambios } o { error }.
function validarCambios(cuerpo) {
  const cambios = {};

  if ('nombreGimnasio' in cuerpo) {
    const nombre = textoLimpio(cuerpo.nombreGimnasio);
    if (!nombre) return { error: 'El nombre del gimnasio es obligatorio' };
    if (nombre.length > 150) return { error: 'El nombre del gimnasio no puede pasar de 150 caracteres' };
    cambios.nombreGimnasio = nombre;
  }

  if ('domicilio' in cuerpo) {
    const domicilio = textoLimpio(cuerpo.domicilio);
    if (domicilio && domicilio.length > 250) return { error: 'El domicilio no puede pasar de 250 caracteres' };
    cambios.domicilio = domicilio;
  }

  if ('telefono' in cuerpo) {
    const telefono = textoLimpio(cuerpo.telefono);
    if (telefono && telefono.length > 30) return { error: 'El teléfono no puede pasar de 30 caracteres' };
    cambios.telefono = telefono;
  }

  // El RUC es opcional (hay gimnasios que no emiten comprobantes), pero si
  // viene tiene que ser uno válido para SUNAT.
  if ('ruc' in cuerpo) {
    const ruc = textoLimpio(cuerpo.ruc);
    if (ruc && !rucValido(ruc)) {
      return { error: 'El RUC no es válido: debe tener 11 dígitos, empezar con 10 o 20 y cerrar con el dígito verificador correcto' };
    }
    cambios.ruc = ruc;
  }

  // Números enteros dentro de su rango. "5" (texto) o 5.5 no pasan.
  for (const [campo, { min, max, nombre }] of Object.entries(LIMITES)) {
    if (!(campo in cuerpo)) continue;
    const valor = cuerpo[campo];
    if (!Number.isInteger(valor) || valor < min || valor > max) {
      return { error: `${nombre} deben ser un número entero entre ${min} y ${max}` };
    }
    cambios[campo] = valor;
  }

  // El umbral del rostro no es entero: va de 0.2 a 0.8, con hasta 3 decimales.
  // Más alto = más estricto (más socios no reconocidos); más bajo = más
  // permisivo (más riesgo de confundir a dos personas, el error caro).
  if ('umbralRostro' in cuerpo) {
    const valor = cuerpo.umbralRostro;
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0.2 || valor > 0.8) {
      return { error: 'El umbral del rostro debe ser un número entre 0.2 y 0.8' };
    }
    cambios.umbralRostro = Math.round(valor * 1000) / 1000;
  }

  return { cambios };
}

const ConfiguracionController = {
  // GET /api/configuracion/publica  (sin sesión: la portada)
  async publica(req, res) {
    return res.json(await ConfiguracionModel.publica());
  },

  // GET /api/configuracion
  async obtener(req, res) {
    return res.json(await ConfiguracionModel.obtener());
  },

  // PATCH /api/configuracion   { diasAviso: 7 }  -> solo lo que cambia
  async actualizar(req, res) {
    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, CAMPOS);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }
    if (Object.keys(cuerpo).length === 0) {
      return res.status(400).json({ mensaje: 'No llegó ningún cambio' });
    }

    const { cambios, error } = validarCambios(cuerpo);
    if (error) return res.status(400).json({ mensaje: error });

    // req.usuario lo puso verificarToken: queda como "actualizado por".
    return res.json(await ConfiguracionModel.actualizar(cambios, req.usuario.id));
  },
};

module.exports = ConfiguracionController;
