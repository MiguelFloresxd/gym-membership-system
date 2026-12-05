import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DatosDni } from '../models/documento';

const API_URL = '/api/documentos';

/**
 * Consulta de documentos de identidad. El navegador le pregunta a NUESTRO
 * backend, nunca a ApisPeru: el token del servicio vive en el .env del
 * servidor y no debe llegar al navegador, donde cualquiera podría leerlo.
 */
@Injectable({ providedIn: 'root' })
export class Documentos {
  private readonly http = inject(HttpClient);

  /** 200 encontrado · 409 ya es socio · 404 no existe · 503 servicio caído · 400 formato */
  consultarDni(dni: string): Observable<DatosDni> {
    return this.http.get<DatosDni>(`${API_URL}/dni/${dni}`);
  }
}
