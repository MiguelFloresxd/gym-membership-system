// RUC peruano: 11 dígitos, empieza con 10 (persona) o 20 (empresa) y el
// último dígito es un verificador que SUNAT calcula con los 10 anteriores.
// Es la misma regla del sistema original (RucPeruano.EsValido): detecta un
// dígito mal tipeado antes de que llegue a una boleta.
const FACTORES = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

function rucValido(ruc) {
  if (typeof ruc !== 'string' || !/^\d{11}$/.test(ruc)) return false;
  if (!['10', '20'].includes(ruc.slice(0, 2))) return false;

  // Cada uno de los 10 primeros dígitos se multiplica por su factor.
  let suma = 0;
  for (let i = 0; i < 10; i++) suma += Number(ruc[i]) * FACTORES[i];

  let verificador = 11 - (suma % 11);
  if (verificador === 10) verificador = 0;
  if (verificador === 11) verificador = 1;

  return verificador === Number(ruc[10]);
}

module.exports = { rucValido };
