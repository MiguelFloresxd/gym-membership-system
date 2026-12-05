import { EstadoMembresia, Membresia } from '../models/membresia';
import { fechaCorta } from './formato-fecha';
import { precioSoles } from './formato-plan';

const ETIQUETAS: Record<EstadoMembresia, string> = {
  vigente: 'Vigente',
  'por-vencer': 'Por vencer',
  vencida: 'Vencida',
  congelada: 'Congelada',
};

/** 'por-vencer' -> "Por vencer" */
export function etiquetaEstado(estado: EstadoMembresia): string {
  return ETIQUETAS[estado];
}

/** La frase corta que acompaña al estado en las tablas. */
export function detalleEstado(m: Membresia): string {
  switch (m.estado) {
    case 'congelada':
      return `desde el ${fechaCorta(m.congeladaDesde!)}`;
    case 'vencida':
      return m.diasRestantes === -1 ? 'venció ayer' : `venció hace ${-m.diasRestantes} días`;
    default:
      if (m.diasRestantes === 0) return 'vence hoy';
      if (m.diasRestantes === 1) return 'vence mañana';
      return `quedan ${m.diasRestantes} días`;
  }
}

/** 35 -> "Debe S/ 35"   ·   0 -> "Pagado"   ·   -10 -> "A favor S/ 10" */
export function textoSaldo(saldo: number): string {
  if (saldo > 0) return `Debe ${precioSoles(saldo)}`;
  if (saldo < 0) return `A favor ${precioSoles(-saldo)}`;
  return 'Pagado';
}
