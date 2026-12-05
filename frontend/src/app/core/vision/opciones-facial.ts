/**
 * Parámetros de la cámara y del análisis. Dependen del equipo: de la cámara,
 * de la altura a la que está y de la luz del local. Por eso se guardan en el
 * NAVEGADOR de cada kiosco (localStorage) y no en la base: ajustar un kiosco
 * no debe descalibrar a otro. Igual que el config.local.json del sistema
 * original.
 *
 * El umbral de parecido NO está aquí: compara el servidor, y lo fija el
 * administrador en Configuración.
 *
 * Valores por defecto: los calibrados en el sistema original con la cámara
 * del gimnasio.
 */
export interface OpcionesFacial {
  activo: boolean; // en false el kiosco no enciende la cámara
  camaraId: string; // '' = la cámara predeterminada del equipo
  fraccionMinima: number; // ancho mínimo de la cara, en fracción del ancho de la imagen
  frontalidadMinima: number; // 0 = acepta cualquier perfil; 1 = solo perfectamente de frente
  intervaloEscaneoMs: number; // cada cuánto analiza el kiosco
  intervaloCapturaMs: number; // cada cuánto analiza el registro (más rápido: dura poco)
  muestras: number; // muestras que se capturan en el registro
  espacioEntreMuestrasMs: number; // para que las muestras no salgan del mismo instante
  segundosLimiteRegistro: number; // tiempo máximo para completar el registro
  visor: boolean; // mostrar la imagen de la cámara en el kiosco
}

export const OPCIONES_POR_DEFECTO: OpcionesFacial = {
  activo: true,
  camaraId: '',
  fraccionMinima: 0.1,
  frontalidadMinima: 0.45,
  intervaloEscaneoMs: 200,
  intervaloCapturaMs: 100,
  muestras: 5,
  espacioEntreMuestrasMs: 700,
  segundosLimiteRegistro: 18,
  visor: true,
};

const CLAVE = 'gym_facial';

/** Lo guardado en este navegador, completado con los valores por defecto. */
export function leerOpciones(): OpcionesFacial {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? '{}');
    return { ...OPCIONES_POR_DEFECTO, ...guardado };
  } catch {
    return { ...OPCIONES_POR_DEFECTO }; // navegación privada o almacenamiento bloqueado
  }
}

export function guardarOpciones(opciones: OpcionesFacial): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(opciones));
  } catch {
    // Sin almacenamiento, los cambios valen hasta cerrar la pestaña.
  }
}

/** Texto para el socio según lo que falla en su cara. */
export const MENSAJES_MOTIVO: Record<string, [string, string]> = {
  'sin-rostro': ['Ubícate frente a la cámara', 'Buscando tu rostro'],
  'fuera-de-cuadro': ['Ubica tu rostro completo dentro del recuadro', 'Solo se ve una parte de tu cara'],
  'muy-lejos': ['Acércate un poco más', 'Tu rostro se ve muy pequeño'],
  'de-perfil': ['Mira de frente a la cámara', 'Necesitamos verte de frente'],
  ok: ['Perfecto, no te muevas', ''],
};
