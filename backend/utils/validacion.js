// Funciones pequeñas que usan todos los controladores al revisar lo que
// llega en req.body. Ninguna responde al cliente: solo informan, y el
// controlador decide qué código de estado corresponde.

// Devuelve los campos del cuerpo que el endpoint no acepta. Sirve para
// avisar de un error de tipeo ("telfono") en vez de ignorarlo en silencio,
// y para que nadie pueda mandar un "id" o un "creadoEn" inventado.
function camposDesconocidos(cuerpo, permitidos) {
  return Object.keys(cuerpo).filter((campo) => !permitidos.includes(campo));
}

// Texto sin espacios sobrantes; un texto vacío se guarda como NULL,
// no como "", para que "sin teléfono" signifique siempre lo mismo.
function textoLimpio(valor) {
  if (valor === undefined || valor === null) return null;
  const limpio = String(valor).trim();
  return limpio === '' ? null : limpio;
}

module.exports = { camposDesconocidos, textoLimpio };
