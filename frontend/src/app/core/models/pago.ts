export type MetodoPago = 'efectivo' | 'yape' | 'tarjeta' | 'transferencia';

/** Un pago tal como lo devuelve la API (aRespuesta() de pago.model.js). */
export interface Pago {
  id: number;
  membresiaId: number;
  monto: number;
  metodo: MetodoPago;
  fechaPago: string; // "YYYY-MM-DD"
  creadoEn: string;
}

/** Lo que se ENVÍA al registrar un pago. La membresía va en la URL. */
export interface DatosPago {
  monto: number;
  metodo: MetodoPago;
  fechaPago: string;
}
