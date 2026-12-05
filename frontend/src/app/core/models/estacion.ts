/** Los cuatro ejercicios que cuenta la estación (la misma lista que el backend). */
export type IdEjercicio = 'sentadilla' | 'curl' | 'press' | 'jumping';

export const NOMBRES_EJERCICIO: Record<IdEjercicio, string> = {
  sentadilla: 'Sentadilla',
  curl: 'Curl de bíceps',
  press: 'Press de hombros',
  jumping: 'Jumping jacks',
};

/** Con quién habla la estación (POST /api/estacion/identificar). */
export interface SocioEstacion {
  id: number;
  nombre: string;
  nombreCompleto: string;
}

export interface Identificacion {
  socio: SocioEstacion;
  via: 'rostro' | 'dni';
  parecido?: number;
}

/** Una serie terminada: lo que se manda al guardar la sesión. */
export interface Serie {
  ejercicio: IdEjercicio;
  repeticiones: number;
  correctas: number;
  segundos: number;
}

export interface SesionGuardada {
  id: number;
  creadoEn: string;
  series: number;
  segundos: number;
}
