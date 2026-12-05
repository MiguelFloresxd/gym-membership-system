import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DatosTipoMembresia, PlanPublico, TipoMembresia } from '../models/tipo-membresia';

const API_URL = '/api/tipos-membresia';
const API_PUBLICA = '/api/planes-publicos';

export type FiltroActivo = 'todos' | 'activos' | 'inactivos';

/**
 * Un método por endpoint del catálogo de planes. Igual que el servicio de
 * socios: no guarda datos ni conoce pantallas, solo devuelve Observables.
 */
@Injectable({ providedIn: 'root' })
export class TiposMembresia {
  private readonly http = inject(HttpClient);

  /** GET /api/tipos-membresia o ?activo=true | ?activo=false */
  listar(filtro: FiltroActivo = 'todos'): Observable<TipoMembresia[]> {
    let parametros = new HttpParams();
    if (filtro !== 'todos') {
      parametros = parametros.set('activo', filtro === 'activos' ? 'true' : 'false');
    }
    return this.http.get<TipoMembresia[]>(API_URL, { params: parametros });
  }

  /** GET /api/tipos-membresia/:id */
  obtener(id: number): Observable<TipoMembresia> {
    return this.http.get<TipoMembresia>(`${API_URL}/${id}`);
  }

  /** POST /api/tipos-membresia -> 201 */
  crear(datos: DatosTipoMembresia): Observable<TipoMembresia> {
    return this.http.post<TipoMembresia>(API_URL, datos);
  }

  /** PUT /api/tipos-membresia/:id -> el plan COMPLETO; lo que no se envía se pierde */
  reemplazar(id: number, datos: DatosTipoMembresia): Observable<TipoMembresia> {
    return this.http.put<TipoMembresia>(`${API_URL}/${id}`, datos);
  }

  /** PATCH /api/tipos-membresia/:id -> solo { activo } */
  cambiarActivo(id: number, activo: boolean): Observable<TipoMembresia> {
    return this.http.patch<TipoMembresia>(`${API_URL}/${id}`, { activo });
  }

  /** GET /api/planes-publicos -> sin token; lo usa la portada */
  listarPublicos(): Observable<PlanPublico[]> {
    return this.http.get<PlanPublico[]>(API_PUBLICA);
  }
}
