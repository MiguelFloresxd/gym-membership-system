import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DatosSocio, Socio } from '../models/socio';
import { FichaSocio } from '../models/ficha-socio';

const API_URL = '/api/socios';

/**
* Único lugar del frontend que sabe cómo se llama cada endpoint de socios.
* No guarda datos ni conoce ninguna pantalla: recibe y devuelve 
Observables.
* El token lo agrega authInterceptor, por eso aquí no aparece.
*/
@Injectable({ providedIn: 'root' })
export class Socios {
 private readonly http = inject(HttpClient);

 /** GET /api/socios?buscar=...&papelera=true */
 listar(opciones: { buscar?: string; papelera?: boolean } = {}): Observable<Socio[]> {
  // HttpParams arma la parte de la URL que va después del "?" y se encarga
  // de codificar los caracteres raros (espacios, tildes, "&").
  let parametros = new HttpParams();

  if (opciones.buscar) {
   parametros = parametros.set('buscar', opciones.buscar);
  }
  if (opciones.papelera) {
   parametros = parametros.set('papelera', 'true');
  }

  // Igual que las peticiones del backend, HttpParams es inmutable:
  // .set() devuelve una copia nueva, no modifica la original.
  return this.http.get<Socio[]>(API_URL, { params: parametros });
 }

 /** GET /api/socios/:id */
 obtener(id: number): Observable<Socio> {
  return this.http.get<Socio>(`${API_URL}/${id}`);
 }

 /** POST /api/socios -> 201 */
 crear(datos: DatosSocio): Observable<Socio> {
  return this.http.post<Socio>(API_URL, datos);
 }

 /** PATCH /api/socios/:id -> solo los campos que cambiaron */
 actualizar(id: number, cambios: Partial<DatosSocio>): Observable<Socio> {
  return this.http.patch<Socio>(`${API_URL}/${id}`, cambios);
 }

 /** DELETE /api/socios/:id -> 204, sin cuerpo: por eso Observable<void> */
 eliminar(id: number): Observable<void> {
  return this.http.delete<void>(`${API_URL}/${id}`);
 }

 /** POST /api/socios/:id/restaurar -> el cuerpo vacío es obligatorio en post() */
 restaurar(id: number): Observable<Socio> {
  return this.http.post<Socio>(`${API_URL}/${id}/restaurar`, {});
 }

 /** GET /api/socios/:id/ficha -> datos, membresía actual, deuda y asistencia */
 ficha(id: number): Observable<FichaSocio> {
  return this.http.get<FichaSocio>(`${API_URL}/${id}/ficha`);
 }

 /** POST /api/socios/:id/rostro -> 201. Reemplaza las muestras anteriores. */
 registrarRostro(id: number, muestras: number[][], foto: string | null): Observable<{ muestras: number; peorParecido: number }> {
  return this.http.post<{ muestras: number; peorParecido: number }>(`${API_URL}/${id}/rostro`, { muestras, foto });
 }

 /** DELETE /api/socios/:id/rostro -> 204 */
 borrarRostro(id: number): Observable<void> {
  return this.http.delete<void>(`${API_URL}/${id}/rostro`);
 }
}