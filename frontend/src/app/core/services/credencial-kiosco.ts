import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContextToken } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';

/**
 * Marca que se pone en una petición para que authInterceptor le agregue la
 * credencial del KIOSCO en lugar de la sesión del personal. La usa solo el
 * servicio Ingresos.
 */
export const CON_CREDENCIAL_KIOSCO = new HttpContextToken<boolean>(() => false);

// sessionStorage y no localStorage: la credencial vive solo en la pestaña
// del kiosco. Sobrevive a un F5 en esa pestaña, pero las demás pestañas
// del sistema no la ven, y desaparece al cerrarla.
const CLAVE = 'gym_kiosco';
const API_URL = '/api/auth/kiosco';

@Injectable({ providedIn: 'root' })
export class CredencialKiosco {
  private readonly http = inject(HttpClient);

  obtener(): string | null {
    return sessionStorage.getItem(CLAVE);
  }

  /**
   * POST /api/auth/kiosco con la sesión del administrador (la agrega el
   * interceptor). Desde ese momento la pestaña trabaja con su propia
   * credencial, aunque el administrador cierre sesión en otra pestaña.
   */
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
