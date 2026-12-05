import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Configuracion, ConfiguracionPublica, DatosConfiguracion } from '../models/configuracion';

const API = '/api/configuracion';

/** La configuración es UNA sola: no hay id en ninguna dirección. */
@Injectable({ providedIn: 'root' })
export class ConfiguracionApi {
  private readonly http = inject(HttpClient);

  /** Sin sesión: nombre, domicilio y teléfono para la portada. */
  publica(): Observable<ConfiguracionPublica> {
    return this.http.get<ConfiguracionPublica>(`${API}/publica`);
  }

  obtener(): Observable<Configuracion> {
    return this.http.get<Configuracion>(API);
  }

  /** PATCH: solo los campos que cambiaron. Solo el administrador. */
  actualizar(cambios: Partial<DatosConfiguracion>): Observable<Configuracion> {
    return this.http.patch<Configuracion>(API, cambios);
  }
}
