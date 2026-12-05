/**
 * Los cuatro estados posibles. No vienen de una columna de la base: el
 * backend los calcula en cada respuesta con la fecha de hoy.
 */
export type EstadoMembresia = 'vigente' | 'por-vencer' | 'vencida' | 'congelada';

/**
 * Una membresía tal como la devuelve la API. Coincide campo por campo con
 * aRespuesta() de backend/models/membresia.model.js.
 * Las fechas llegan como texto "YYYY-MM-DD", sin hora.
 */
export interface Membresia {
  id: number;
  socioId: number;
  socioDni: string;
  socioNombre: string;
  tipoMembresiaId: number;
  planNombre: string;
  precioAcordado: number;
  fechaInicio: string;
  fechaFin: string;
  congeladaDesde: string | null;
  estado: EstadoMembresia;
  diasRestantes: number;
  totalPagado: number;
  saldoPendiente: number; // negativo = saldo a favor del socio
  usuarioId: number; // quién la vendió
  vendidaPor: string | null;
  creadoEn: string;
}

/**
 * Lo que se ENVÍA para contratar. No hay socioId (va en la URL) ni
 * fechaFin (la calcula el servidor con los meses del plan).
 */
export interface DatosContrato {
  tipoMembresiaId: number;
  fechaInicio: string;
  precioAcordado: number;
}
