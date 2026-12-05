import { HttpErrorResponse } from '@angular/common/http';

/**
* Traduce un error de HttpClient al texto que se muestra en pantalla.
* La API siempre responde { "mensaje": "..." } cuando algo sale mal, así
* que se aprovecha ese texto en lugar de inventar uno genérico: si el DNI
* está repetido, el usuario lee exactamente lo que dijo el servidor.
*/
export function mensajeDeError(error: unknown, porDefecto = 'No se pudo completar la operación.'): string {
 if (error instanceof HttpErrorResponse) {
  // status 0 significa que la petición nunca llegó: el backend está apagado
  // o el navegador bloqueó la llamada.
  if (error.status === 0) {
   return 'No se pudo conectar con el servidor. Revisa que el backend esté corriendo.';
  }

  const cuerpo = error.error as { mensaje?: string } | null;
  if (cuerpo?.mensaje) {
   return cuerpo.mensaje;
  }
 }

 return porDefecto;
}
