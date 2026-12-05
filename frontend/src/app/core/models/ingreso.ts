import { EstadoMembresia } from './membresia';

export type MotivoRechazo = 'sin-membresia' | 'vencida' | 'congelada' | 'fuera-de-horario';

/**
 * Lo que devuelve POST /api/ingresos: todo lo que la pantalla de check-in
 * muestra, en un solo objeto (función respuesta() del controlador).
 * Los campos de la membresía son null cuando el socio nunca contrató una.
 */
export interface ResultadoCheckIn {
  id: number | null; // null cuando duplicado: no se guardó ninguna fila
  resultado: 'permitido' | 'denegado';
  duplicado: boolean;
  motivo: MotivoRechazo | null;
  socioId: number;
  socioDni: string;
  socioNombre: string;
  planNombre: string | null;
  fechaFin: string | null;
  estadoMembresia: EstadoMembresia | null;
  diasRestantes: number | null;
  saldoPendiente: number | null;
  mensaje: string;
  via?: 'dni' | 'rostro'; // cómo se identificó al socio
  parecido?: number; // solo vía rostro: el coseno con su rostro guardado
}

/** GET /api/ingresos/rostro/estado: para la línea de diagnóstico del kiosco. */
export interface EstadoRostros {
  sociosConRostro: number;
  muestras: number;
  umbral: number;
}

/** El 404 de POST /api/ingresos/rostro: nadie se parece lo suficiente. */
export interface NoReconocido {
  mensaje: string;
  parecido: number; // el mejor parecido encontrado, aunque no llegue
  umbral: number;
}
