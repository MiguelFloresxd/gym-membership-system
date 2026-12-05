import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DatosFichaMedica, FichaMedica } from '../models/ficha-medica';

const API = '/api';

@Injectable({ providedIn: 'root' })
export class FichasMedicas {
  private readonly http = inject(HttpClient);

  /** GET /api/socios/:id/ficha-medica */
  obtener(socioId: number): Observable<FichaMedica | null> {
    return this.http.get<FichaMedica | null>(`${API}/socios/${socioId}/ficha-medica`);
  }

  /** PUT /api/socios/:id/ficha-medica */
  guardar(socioId: number, datos: DatosFichaMedica): Observable<FichaMedica> {
    return this.http.put<FichaMedica>(`${API}/socios/${socioId}/ficha-medica`, datos);
  }
}
