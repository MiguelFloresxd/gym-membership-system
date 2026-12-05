import { MotivoRechazo } from '../models/ingreso';
import { EstadoSocio } from '../models/reporte';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** "2026-06" -> "jun" */
export function nombreMes(mes: string): string {
  return MESES[Number(mes.slice(5, 7)) - 1];
}

/** 1 -> "Lun" ... 7 -> "Dom" (la API cuenta desde el lunes) */
export function nombreDiaSemana(dia: number): string {
  return DIAS[dia - 1];
}

const ESTADOS: Record<EstadoSocio, string> = {
  vigente: 'Vigentes',
  'por-vencer': 'Por vencer',
  vencida: 'Vencidas',
  congelada: 'Congeladas',
  'sin-membresia': 'Sin membresía',
};

/** 'por-vencer' -> "Por vencer" (en plural: cuenta socios) */
export function etiquetaEstadoSocio(estado: EstadoSocio): string {
  return ESTADOS[estado];
}

const MOTIVOS: Record<MotivoRechazo, string> = {
  'sin-membresia': 'Sin membresía',
  vencida: 'Membresía vencida',
  congelada: 'Membresía congelada',
  'fuera-de-horario': 'Fuera de horario',
};

/** 'fuera-de-horario' -> "Fuera de horario" */
export function etiquetaMotivo(motivo: MotivoRechazo | null): string {
  return motivo ? MOTIVOS[motivo] : '';
}

/** Porcentaje de un valor respecto del máximo, para la altura de una barra. */
export function porcentaje(valor: number, maximo: number): number {
  return maximo === 0 ? 0 : Math.round((valor / maximo) * 100);
}
