// Cuentas sobre vectores faciales: las mismas de SimilitudFacial.cs del
// sistema original. Viven juntas porque las usan tres lugares que TIENEN que
// coincidir: el reconocimiento en el kiosco, la revisión de que las muestras
// de un registro sean de la misma persona y la búsqueda de duplicados.

const LARGO_VECTOR = 128; // SFace describe una cara con 128 números

// Divide el vector por su largo: queda de largo 1. Así el coseno entre dos
// vectores es simplemente la suma de sus productos.
function normalizar(vector) {
  const largo = Math.sqrt(vector.reduce((suma, x) => suma + x * x, 0));
  if (largo < 1e-12) return vector; // un vector nulo no se puede normalizar
  return vector.map((x) => x / largo);
}

// Parecido entre dos caras: 1 = idénticas, 0 = nada que ver.
// Supone vectores YA normalizados.
function coseno(a, b) {
  let suma = 0;
  for (let i = 0; i < a.length; i++) suma += a[i] * b[i];
  return suma;
}

// El par MÁS distinto entre las muestras de un registro. Todos contra todos:
// si la intrusa fuera justo la primera, comparar contra ella daría por buenas
// a las demás.
function peorParecidoEntrePares(vectores) {
  let peor = 1;
  for (let i = 0; i < vectores.length; i++) {
    for (let j = i + 1; j < vectores.length; j++) {
      peor = Math.min(peor, coseno(vectores[i], vectores[j]));
    }
  }
  return peor;
}

// Un vector válido: 128 números finitos.
function esVectorValido(valor) {
  return Array.isArray(valor) && valor.length === LARGO_VECTOR && valor.every((x) => typeof x === 'number' && Number.isFinite(x));
}

module.exports = { LARGO_VECTOR, normalizar, coseno, peorParecidoEntrePares, esVectorValido };
