import { EstadoMembresia } from './membresia';
import { MotivoRechazo } from './ingreso';

/**
 * Las cuatro respuestas de /api/reportes. Coinciden campo por campo con lo
 * que arma backend/controllers/reportes.controller.js.
 */

/** GET /api/reportes/cobros?meses=6 */
export interface ReporteCobros {
  desde: string; // primer día del mes más antiguo, "YYYY-MM-DD"
  hasta: string; // hoy
  total: number;
  pagos: number;
  meses: { mes: string; total: number; pagos: number }[]; // mes = "YYYY-MM"
}

/** Los cuatro estados de siempre, más los socios que nunca contrataron. */
export type EstadoSocio = EstadoMembresia | 'sin-membresia';

/** GET /api/reportes/membresias */
export interface ReporteMembresias {
  fecha: string;
  socios: number;
  diasAviso: number; // «por vencer» = le quedan estos días o menos (Configuración)
  porEstado: Record<EstadoSocio, number>;
  porCobrar: { membresias: number; total: number };
}

/** GET /api/reportes/asistencia?desde=&hasta= */
export interface ReporteAsistencia {
  desde: string;
  hasta: string;
  permitidos: number;
  denegados: number;
  dias: { fecha: string; permitidos: number; denegados: number }[];
  porDiaSemana: { dia: number; permitidos: number }[]; // 1 = lunes ... 7 = domingo
  porHora: { hora: number; permitidos: number }[]; // 0 ... 23
}

/** Una fila de GET /api/reportes/asistencia/:fecha */
export interface IngresoDelDia {
  id: number;
  hora: string; // "18:42", hora local
  resultado: 'permitido' | 'denegado';
  motivo: MotivoRechazo | null;
  estadoMembresia: EstadoMembresia | null;
  socioId: number;
  socioDni: string;
  socioNombre: string;
}

/** GET /api/reportes/asistencia/:fecha */
export interface AsistenciaDelDia {
  fecha: string;
  permitidos: number;
  denegados: number;
  ingresos: IngresoDelDia[];
}

/** Una venta: una membresía contratada en el rango. */
export interface Venta {
  id: number;
  fecha: string; // día local en que se contrató, "YYYY-MM-DD"
  usuarioId: number;
  vendidaPor: string;
  socioId: number;
  socioNombre: string;
  planNombre: string;
  precioAcordado: number;
  totalPagado: number;
  saldoPendiente: number;
}

/** GET /api/reportes/ventas?desde=&hasta=&usuarioId= */
export interface ReporteVentas {
  desde: string;
  hasta: string;
  membresias: number;
  total: number;
  porUsuario: { usuarioId: number; nombre: string; activo: boolean; membresias: number; total: number }[];
  ventas: Venta[];
}
