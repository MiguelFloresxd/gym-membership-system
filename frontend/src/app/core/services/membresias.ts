import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DatosContrato, EstadoMembresia, Membresia } from '../models/membresia';

const API = '/api';

/** Un método por endpoint de membresías. Mismo patrón que Socios y TiposMembresia. */
@Injectable({ providedIn: 'root' })
export class Membresias {
  private readonly http = inject(HttpClient);

  /** GET /api/membresias o ?estado=por-vencer */
  listar(estado?: EstadoMembresia): Observable<Membresia[]> {
    let parametros = new HttpParams();
    if (estado) {
      parametros = parametros.set('estado', estado);
    }
    return this.http.get<Membresia[]>(`${API}/membresias`, { params: parametros });
  }

  /** GET /api/membresias/:id */
  obtener(id: number): Observable<Membresia> {
    return this.http.get<Membresia>(`${API}/membresias/${id}`);
  }

  /** GET /api/socios/:id/membresias -> historial de un socio */
  listarDeSocio(socioId: number): Observable<Membresia[]> {
    return this.http.get<Membresia[]>(`${API}/socios/${socioId}/membresias`);
  }

  /** POST /api/socios/:id/membresias -> 201 con la membresía ya calculada */
  contratar(socioId: number, datos: DatosContrato): Observable<Membresia> {
    return this.http.post<Membresia>(`${API}/socios/${socioId}/membresias`, datos);
  }

  /** POST /api/membresias/:id/congelar (acción: el cuerpo va vacío) */
  congelar(id: number): Observable<Membresia> {
    return this.http.post<Membresia>(`${API}/membresias/${id}/congelar`, {});
  }

  /** POST /api/membresias/:id/descongelar */
  descongelar(id: number): Observable<Membresia> {
    return this.http.post<Membresia>(`${API}/membresias/${id}/descongelar`, {});
  }
}
