import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AsistenciaDelDia, ReporteAsistencia, ReporteCobros, ReporteMembresias, ReporteVentas } from '../models/reporte';

const API = '/api/reportes';

/** Un método por reporte. Todos son GET: un reporte solo lee. */
@Injectable({ providedIn: 'root' })
export class Reportes {
  private readonly http = inject(HttpClient);

  /** GET /api/reportes/cobros?meses=6 */
  cobros(meses: number): Observable<ReporteCobros> {
    const parametros = new HttpParams().set('meses', meses);
    return this.http.get<ReporteCobros>(`${API}/cobros`, { params: parametros });
  }

  /** GET /api/reportes/membresias */
  membresias(): Observable<ReporteMembresias> {
    return this.http.get<ReporteMembresias>(`${API}/membresias`);
  }

  /** GET /api/reportes/asistencia?desde=2026-10-08&hasta=2026-11-04 */
  asistencia(desde: string, hasta: string): Observable<ReporteAsistencia> {
    const parametros = new HttpParams().set('desde', desde).set('hasta', hasta);
    return this.http.get<ReporteAsistencia>(`${API}/asistencia`, { params: parametros });
  }

  /** GET /api/reportes/asistencia/2026-11-04 */
  asistenciaDelDia(fecha: string): Observable<AsistenciaDelDia> {
    return this.http.get<AsistenciaDelDia>(`${API}/asistencia/${fecha}`);
  }

  /** GET /api/reportes/ventas?desde=2026-11-01&hasta=2026-11-08&usuarioId=2 (usuarioId opcional) */
  ventas(desde: string, hasta: string, usuarioId: number | null): Observable<ReporteVentas> {
    let parametros = new HttpParams().set('desde', desde).set('hasta', hasta);
    if (usuarioId !== null) parametros = parametros.set('usuarioId', usuarioId);
    return this.http.get<ReporteVentas>(`${API}/ventas`, { params: parametros });
  }
}
