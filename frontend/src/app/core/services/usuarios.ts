import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DatosUsuario, Usuario } from '../models/usuario';

const API = '/api/usuarios';

/** Un método por endpoint de /api/usuarios. Solo los usa un administrador. */
@Injectable({ providedIn: 'root' })
export class Usuarios {
  private readonly http = inject(HttpClient);

  listar(): Observable<Usuario[]> {
    return this.http.get<Usuario[]>(API);
  }

  obtener(id: number): Observable<Usuario> {
    return this.http.get<Usuario>(`${API}/${id}`);
  }

  crear(datos: DatosUsuario): Observable<Usuario> {
    return this.http.post<Usuario>(API, datos);
  }

  /** Nombre, email y rol. La contraseña y el estado tienen su propia acción. */
  actualizar(id: number, datos: Partial<Omit<DatosUsuario, 'password'>>): Observable<Usuario> {
    return this.http.patch<Usuario>(`${API}/${id}`, datos);
  }

  desactivar(id: number): Observable<Usuario> {
    return this.http.post<Usuario>(`${API}/${id}/desactivar`, {});
  }

  activar(id: number): Observable<Usuario> {
    return this.http.post<Usuario>(`${API}/${id}/activar`, {});
  }

  /** 204: no devuelve nada. */
  cambiarPassword(id: number, password: string): Observable<void> {
    return this.http.post<void>(`${API}/${id}/password`, { password });
  }
}
