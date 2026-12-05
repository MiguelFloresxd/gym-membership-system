import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Identificacion, Serie, SesionGuardada } from '../models/estacion';
import { CON_CREDENCIAL_ESTACION } from './credencial-estacion';

const API_URL = '/api/estacion';
// Todas las peticiones de la estación van con SU credencial, no con la del personal.
const contexto = () => ({ context: new HttpContext().set(CON_CREDENCIAL_ESTACION, true) });

@Injectable({ providedIn: 'root' })
export class Estacion {
  private readonly http = inject(HttpClient);

  /** El socio «inicia sesión» con su cara (vector de 128) o con su DNI. */
  identificar(cuerpo: { vector: number[] } | { dni: string }): Observable<Identificacion> {
    return this.http.post<Identificacion>(`${API_URL}/identificar`, cuerpo, contexto());
  }

  guardarSesion(socioId: number, series: Serie[]): Observable<SesionGuardada> {
    return this.http.post<SesionGuardada>(`${API_URL}/sesiones`, { socioId, series }, contexto());
  }
}
