import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { EstadoRostros, ResultadoCheckIn } from '../models/ingreso';
import { CON_CREDENCIAL_KIOSCO } from './credencial-kiosco';

const API_URL = '/api/ingresos';

@Injectable({ providedIn: 'root' })
export class Ingresos {
  private readonly http = inject(HttpClient);

  /**
   * POST /api/ingresos -> 201 (registrado), 200 (duplicado) o 404 (DNI desconocido).
   * El contexto le avisa al interceptor que use la credencial del kiosco.
   */
  registrar(dni: string): Observable<ResultadoCheckIn> {
    return this.http.post<ResultadoCheckIn>(
      API_URL,
      { dni },
      { context: new HttpContext().set(CON_CREDENCIAL_KIOSCO, true) }
    );
  }

  /** El kiosco vio una cara: ¿de quién es? 200/201 como con el DNI · 404 no se reconoció. */
  reconocer(vector: number[]): Observable<ResultadoCheckIn> {
    return this.http.post<ResultadoCheckIn>(
      `${API_URL}/rostro`,
      { vector },
      { context: new HttpContext().set(CON_CREDENCIAL_KIOSCO, true) }
    );
  }

  estadoRostros(): Observable<EstadoRostros> {
    return this.http.get<EstadoRostros>(`${API_URL}/rostro/estado`, {
      context: new HttpContext().set(CON_CREDENCIAL_KIOSCO, true),
    });
  }
}
