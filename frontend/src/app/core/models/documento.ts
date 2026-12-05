/**
 * GET /api/documentos/dni/:dni cuando el DNI se encuentra (200).
 * fuente: 'apisperu' (RENIEC de verdad) o 'simulado' (DNIs de prueba).
 */
export interface DatosDni {
  dni: string;
  nombre: string;
  paterno: string;
  materno: string | null;
  fuente: 'apisperu' | 'simulado';
}

/** El 409: ese DNI ya es de un socio. Trae su id para abrir su ficha. */
export interface DniOcupado {
  mensaje: string;
  socioId: number;
  enPapelera: boolean;
}
