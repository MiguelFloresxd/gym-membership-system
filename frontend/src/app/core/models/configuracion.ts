/** GET /api/configuracion: la única fila de configuración. */
export interface Configuracion {
  nombreGimnasio: string;
  domicilio: string | null;
  telefono: string | null;
  ruc: string | null;
  /** «Por vencer» cuando le quedan estos días o menos (0 a 60). */
  diasAviso: number;
  /** Minutos en que un socio que ya entró no vuelve a registrarse (0 a 240). */
  minutosEspera: number;
  /** Parecido mínimo (coseno) para reconocer un rostro (0.2 a 0.8). */
  umbralRostro: number;
  /** "2026-11-13 13:55" en hora local, o null si nadie la cambió todavía. */
  actualizadoEn: string | null;
  /** Nombre de quien la cambió por última vez. */
  actualizadoPor: string | null;
}

/** Los campos que se pueden cambiar con PATCH. */
export type DatosConfiguracion = Pick<
  Configuracion,
  'nombreGimnasio' | 'domicilio' | 'telefono' | 'ruc' | 'diasAviso' | 'minutosEspera' | 'umbralRostro'
>;

/** GET /api/configuracion/publica: lo que ve la portada, sin sesión. */
export type ConfiguracionPublica = Pick<Configuracion, 'nombreGimnasio' | 'domicilio' | 'telefono'>;
