import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
 
@Injectable({ providedIn: 'root' })
export class TareasService {
  private readonly baseUrl = '/api/tareas';
 
  constructor(private http: HttpClient) {}
 
  listar(): Observable<any> {
    return this.http.get(this.baseUrl);
  }
 
  obtener(id: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/${id}`);
  }
 
  crear(tarea: any): Observable<any> {
    return this.http.post(this.baseUrl, tarea);
  }
 
  reemplazar(id: number, tarea: any): Observable<any> {
    return this.http.put(`${this.baseUrl}/${id}`, tarea);
  }
 
  actualizarParcial(id: number, cambios: any): Observable<any> {
    return this.http.patch(`${this.baseUrl}/${id}`, cambios);
  }
 
  eliminar(id: number): Observable<any> {
    return this.http.delete(`${this.baseUrl}/${id}`);
  }
}