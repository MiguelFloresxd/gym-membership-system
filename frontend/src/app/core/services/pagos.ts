import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DatosPago, Pago } from '../models/pago';

const API = '/api';

@Injectable({ providedIn: 'root' })
export class Pagos {
  private readonly http = inject(HttpClient);

  /** GET /api/membresias/:id/pagos */
  listar(membresiaId: number): Observable<Pago[]> {
    return this.http.get<Pago[]>(`${API}/membresias/${membresiaId}/pagos`);
  }

  /** POST /api/membresias/:id/pagos -> 201 */
  registrar(membresiaId: number, datos: DatosPago): Observable<Pago> {
    return this.http.post<Pago>(`${API}/membresias/${membresiaId}/pagos`, datos);
  }

  /** DELETE /api/pagos/:id -> 204 sin cuerpo (borrado físico) */
  eliminar(id: number): Observable<void> {
    return this.http.delete<void>(`${API}/pagos/${id}`);
  }
}
