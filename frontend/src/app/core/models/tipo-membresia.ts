/**
 * Un plan tal como lo devuelve GET /api/tipos-membresia.
 * Coincide campo por campo con aRespuesta() de
 * backend/models/tipo-membresia.model.js.
 */
export interface TipoMembresia {
  id: number;
  nombre: string;
  precioBase: number;
  meses: number;
  horarioInicio: string | null; // "HH:MM" o null = sin restricción
  horarioFin: string | null;
  activo: boolean;
  creadoEn: string;
}

/**
 * Lo que se ENVÍA con POST y con PUT: el plan completo, los cinco campos
 * de CAMPOS_DEL_PLAN del controlador. "activo" no va aquí: se cambia aparte,
 * con PATCH.
 */
export interface DatosTipoMembresia {
  nombre: string;
  precioBase: number;
  meses: number;
  horarioInicio: string | null;
  horarioFin: string | null;
}

/**
 * Lo que publica GET /api/planes-publicos (aPublico() del modelo): el mismo
 * plan sin "activo" ni "creadoEn". Omit<> arma ese tipo a partir del otro
 * para no repetir los campos.
 */
export type PlanPublico = Omit<TipoMembresia, 'activo' | 'creadoEn'>;
