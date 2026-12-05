// Consulta de DNI contra un servicio externo (RENIEC a través de ApisPeru).
//
// Es la PRIMERA vez que el backend llama a otra API en lugar de a su propia
// base. Por eso vive en una carpeta aparte (services/): no es un modelo (no
// lee tablas) ni un controlador (no conoce req ni res).
//
// Dos proveedores, elegidos con DNI_PROVEEDOR en el .env:
//   apisperu -> el servicio real. Necesita APISPERU_TOKEN.
//   simulado -> una lista fija de DNIs de prueba. No usa internet ni token:
//               sirve para clase y para que las pruebas .http no dependan
//               de un servicio de terceros.
//
// Siempre devuelve uno de tres resultados, nunca lanza un error:
//   { estado: 'encontrado', datos: { nombre, paterno, materno } }
//   { estado: 'no-encontrado' }
//   { estado: 'no-disponible' }   (sin red, token vencido, servicio caído, lento)
// Igual que en el sistema original: si falla, el socio se escribe a mano.

const SIMULADOS = require('./dni-simulados');

// Si el servicio no responde en este tiempo, se deja de esperar.
const ESPERA_MAXIMA_MS = 6000;

// RENIEC devuelve todo en mayúsculas: "MARIA DEL CARMEN" -> "Maria Del Carmen".
function nombrePropio(texto) {
  return String(texto ?? '')
    .trim()
    .toLocaleLowerCase('es-PE')
    .split(/\s+/)
    .filter(Boolean)
    .map((palabra) => palabra[0].toLocaleUpperCase('es-PE') + palabra.slice(1))
    .join(' ');
}

async function consultarApisPeru(dni) {
  const token = process.env.APISPERU_TOKEN;
  if (!token) return { estado: 'no-disponible' };

  try {
    // El token va en la dirección: esta línea NUNCA se escribe en consola.
    const url = `https://dniruc.apisperu.com/api/v1/dni/${encodeURIComponent(dni)}?token=${encodeURIComponent(token)}`;
    const respuesta = await fetch(url, { signal: AbortSignal.timeout(ESPERA_MAXIMA_MS) });

    // 401 = token inválido o vencido; 5xx = servicio caído.
    if (!respuesta.ok) return { estado: 'no-disponible' };

    const cuerpo = await respuesta.json();

    // Cuando el DNI no existe responde 200 con { success: false } y sin
    // nombres: no basta con mirar el código de estado.
    if (!cuerpo || !cuerpo.nombres) return { estado: 'no-encontrado' };

    return {
      estado: 'encontrado',
      datos: {
        nombre: nombrePropio(cuerpo.nombres),
        paterno: nombrePropio(cuerpo.apellidoPaterno),
        materno: nombrePropio(cuerpo.apellidoMaterno) || null,
      },
    };
  } catch (error) {
    // Sin red, tiempo agotado (AbortSignal) o JSON inválido. Se informa el
    // tipo de error, nunca la dirección (lleva el token).
    console.warn(`[DNI] La consulta a ApisPeru falló: ${error.name}`);
    return { estado: 'no-disponible' };
  }
}

async function consultarSimulado(dni) {
  // Un DNI reservado para probar el caso "servicio caído".
  if (dni === '99999999') return { estado: 'no-disponible' };

  const persona = SIMULADOS[dni];
  if (!persona) return { estado: 'no-encontrado' };
  return { estado: 'encontrado', datos: { ...persona } };
}

// Lo único que usa el resto del sistema.
async function consultarDni(dni) {
  const proveedor = (process.env.DNI_PROVEEDOR || 'simulado').toLowerCase();
  const resultado = proveedor === 'apisperu' ? await consultarApisPeru(dni) : await consultarSimulado(dni);
  return { ...resultado, fuente: proveedor === 'apisperu' ? 'apisperu' : 'simulado' };
}

module.exports = { consultarDni, nombrePropio };
