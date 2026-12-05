/**
 * Ajustes de la estación que dependen del EQUIPO (como las opciones del
 * kiosco): se guardan en el navegador de esa PC, no en la base.
 */
export interface OpcionesEstacion {
  camaraId: string; // '' = la predeterminada
  gpu: boolean; // MediaPipe con la tarjeta de video (más rápido si la PC tiene una buena)
  espejo: boolean; // el avatar se mueve como un espejo
  avatar: boolean; // mostrar el avatar de Unity (en una PC lenta se puede apagar)
  minutosInactivo: number; // sin nadie frente a la cámara: se guarda y se cierra la sesión del socio
}

export const OPCIONES_ESTACION: OpcionesEstacion = {
  camaraId: '',
  gpu: false,
  espejo: true,
  avatar: true,
  minutosInactivo: 1,
};

const CLAVE = 'gym_estacion_opciones';

export function leerOpcionesEstacion(): OpcionesEstacion {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? '{}');
    return { ...OPCIONES_ESTACION, ...guardado };
  } catch {
    return { ...OPCIONES_ESTACION };
  }
}

export function guardarOpcionesEstacion(opciones: OpcionesEstacion): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(opciones));
  } catch {
    // sin almacenamiento: los ajustes valen hasta cerrar la pestaña
  }
}
