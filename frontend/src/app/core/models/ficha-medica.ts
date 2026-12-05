export type EstadoAptitud = 'apto' | 'requiere_evaluacion' | 'con_restricciones';

export type GrupoSanguineo = 'O+' | 'O-' | 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'desconocido';

/** Ficha médica y protocolo de emergencia devuelto por la API. */
export interface FichaMedica {
  id: number;
  socioId: number;
  // Cuestionario clínico PAR-Q:
  dolorPecho: boolean;
  problemaCardiaco: boolean;
  mareosDesmayos: boolean;
  cirugiaReciente: boolean;
  hipertension: boolean;
  problemaArticular: boolean;
  // Datos clínicos y emergencias:
  grupoSanguineo: GrupoSanguineo | null;
  alergias: string | null;
  condicionesMedicas: string | null;
  medicamentos: string | null;
  contactoEmergenciaNombre: string;
  contactoEmergenciaTelefono: string;
  contactoEmergenciaParentesco: string | null;
  estadoAptitud: EstadoAptitud; // Calculado automáticamente según el cuestionario
  observaciones: string | null;
  actualizadoEn: string;
  creadoEn: string;
}

/** Lo que se envía al registrar o actualizar la ficha médica. */
export interface DatosFichaMedica {
  dolorPecho?: boolean;
  problemaCardiaco?: boolean;
  mareosDesmayos?: boolean;
  cirugiaReciente?: boolean;
  hipertension?: boolean;
  problemaArticular?: boolean;
  grupoSanguineo?: GrupoSanguineo | null;
  alergias?: string | null;
  condicionesMedicas?: string | null;
  medicamentos?: string | null;
  contactoEmergenciaNombre: string;
  contactoEmergenciaTelefono: string;
  contactoEmergenciaParentesco?: string | null;
  estadoAptitud?: EstadoAptitud;
  observaciones?: string | null;
}
