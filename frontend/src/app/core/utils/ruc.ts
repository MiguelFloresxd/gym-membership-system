import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const FACTORES = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/**
 * RUC peruano: 11 dígitos, empieza con 10 o 20 y el último es el dígito
 * verificador de SUNAT. Es la MISMA regla que revisa el backend
 * (utils/ruc.js); aquí sirve para avisar antes de enviar.
 */
export function rucValido(ruc: string): boolean {
  if (!/^\d{11}$/.test(ruc)) return false;
  if (!['10', '20'].includes(ruc.slice(0, 2))) return false;

  let suma = 0;
  for (let i = 0; i < 10; i++) suma += Number(ruc[i]) * FACTORES[i];

  let verificador = 11 - (suma % 11);
  if (verificador === 10) verificador = 0;
  if (verificador === 11) verificador = 1;

  return verificador === Number(ruc[10]);
}

/**
 * Validador propio para un formulario reactivo. Un validador es una función
 * que recibe el control y devuelve null (está bien) o un objeto con el error.
 * Vacío está bien: el RUC es opcional.
 */
export const validarRuc: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const valor = String(control.value ?? '').trim();
  if (valor === '') return null;
  return rucValido(valor) ? null : { ruc: true };
};
