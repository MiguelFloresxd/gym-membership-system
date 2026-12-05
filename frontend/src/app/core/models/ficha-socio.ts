import { Socio } from './socio';
import { Membresia } from './membresia';
import { MotivoRechazo } from './ingreso';
import { Serie } from './estacion';

/** Un ingreso tal como lo muestra la ficha: ya en hora local. */
export interface IngresoFicha {
  fecha: string; // "YYYY-MM-DD"
  hora: string; // "HH:MM"
  resultado: 'permitido' | 'denegado';
  motivo: MotivoRechazo | null;
}

/** GET /api/socios/:id/ficha: todo lo de un socio en una sola respuesta. */
export interface FichaSocio {
  socio: Socio;
  /** La que evalúa el check-in. null si nunca contrató. */
  membresiaActual: Membresia | null;
  cantidadMembresias: number;
  /** Lo que debe sumando TODAS sus membresías. */
  porCobrar: number;
  asistencia: { ultimos30Dias: number };
  /** Los últimos 10 intentos, permitidos y denegados. */
  ingresos: IngresoFicha[];
  /** La foto de la ficha ("data:image/jpeg;base64,...") o null. */
  foto: string | null;
  /** ¿Tiene muestras faciales? Si no, solo marca con DNI. */
  tieneRostro: boolean;
  /** Las últimas 5 sesiones en la estación de ejercicio. */
  ejercicios: SesionFicha[];
}

/** Una sesión de la estación de ejercicio, en hora local. */
export interface SesionFicha {
  id: number;
  fecha: string;
  hora: string;
  segundos: number;
  series: Serie[];
}
