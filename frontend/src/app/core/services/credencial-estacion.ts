import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContextToken } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';

/**
 * Como CON_CREDENCIAL_KIOSCO, pero para la estación de ejercicio: la usa
 * solo el servicio Estacion.
 */
export const CON_CREDENCIAL_ESTACION = new HttpContextToken<boolean>(() => false);

// sessionStorage: vive solo en la pestaña de la estación (igual que el kiosco).
const CLAVE = 'gym_estacion';
const API_URL = '/api/auth/estacion';

@Injectable({ providedIn: 'root' })
export class CredencialEstacion {
  private readonly http = inject(HttpClient);

  obtener(): string | null {
    return sessionStorage.getItem(CLAVE);
  }

  /** POST /api/auth/estacion con la sesión del personal. */
  solicitar(): Observable<string> {
    return this.http.post<{ token: string }>(API_URL, {}).pipe(
      map((respuesta) => respuesta.token),
      tap((token) => sessionStorage.setItem(CLAVE, token))
    );
  }

  olvidar(): void {
    sessionStorage.removeItem(CLAVE);
  }
}
