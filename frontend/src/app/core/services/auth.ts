import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { RespuestaLogin, UsuarioSesion } from '../models/usuario-sesion';

const CLAVE_TOKEN = 'gym_token';
const CLAVE_USUARIO = 'gym_usuario';
const API_URL = '/api/auth';

@Injectable({
  providedIn: 'root',
})
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly usuario = signal<UsuarioSesion | null>(this.leerUsuarioGuardado());

  readonly usuarioActual = this.usuario.asReadonly();
  readonly estaAutenticado = computed(() => this.usuario() !== null);

  /** true si quien inició sesión es administrador. La barra y los botones lo usan. */
  readonly esAdmin = computed(() => this.usuario()?.rol === 'admin');

  login(email: string, password: string): Observable<RespuestaLogin> {
    return this.http.post<RespuestaLogin>(`${API_URL}/login`, { email, password }).pipe(
      tap((respuesta) => this.guardarSesion(respuesta))
    );
  }

  /**
   * Pide al servidor los datos actuales de quien inició sesión y actualiza
   * los guardados. Se llama al abrir la página: si ayer el administrador le
   * cambió el rol a alguien, la barra ya lo muestra hoy. (El servidor no
   * depende de esto: siempre lee el rol de la base.)
   */
  refrescarPerfil(): void {
    if (!this.estaAutenticado()) return;
    this.http.get<{ usuario: UsuarioSesion }>(`${API_URL}/perfil`).subscribe({
      next: ({ usuario }) => this.actualizarSiEsLaSesion(usuario),
      error: () => {}, // un 401 ya lo atiende el interceptor
    });
  }

  /** Si el usuario editado es quien está usando el sistema, refresca sus datos. */
  actualizarSiEsLaSesion(usuario: UsuarioSesion): void {
    const actual = this.usuario();
    if (!actual || actual.id !== usuario.id) return;
    const datos: UsuarioSesion = { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol };
    localStorage.setItem(CLAVE_USUARIO, JSON.stringify(datos));
    this.usuario.set(datos);
  }

  logout(): void {
    this.borrarSesion();
    this.router.navigate(['/']);
  }

  /** La sesión venció: se borra y se pide iniciar sesión otra vez. */
  sesionVencida(): void {
    this.borrarSesion();
    this.router.navigate(['/login']);
  }

  /**
   * true si el token guardado ya pasó su vencimiento. El JWT lleva la fecha
   * adentro: su parte del medio es un JSON en base64 con el campo "exp"
   * (segundos desde 1970). Se puede LEER sin la clave secreta; lo que no se
   * puede sin ella es FALSIFICARLO, y eso lo comprueba el backend.
   */
  tokenVencido(): boolean {
    const token = this.obtenerToken();
    if (!token) return true;
    try {
      const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const { exp } = JSON.parse(atob(base64)) as { exp?: number };
      return typeof exp === 'number' && exp * 1000 <= Date.now();
    } catch {
      return true; // un token que no se puede leer no sirve
    }
  }

  obtenerToken(): string | null {
    return localStorage.getItem(CLAVE_TOKEN);
  }

  private guardarSesion(respuesta: RespuestaLogin): void {
    localStorage.setItem(CLAVE_TOKEN, respuesta.token);
    localStorage.setItem(CLAVE_USUARIO, JSON.stringify(respuesta.usuario));
    this.usuario.set(respuesta.usuario);
  }

  private borrarSesion(): void {
    localStorage.removeItem(CLAVE_TOKEN);
    localStorage.removeItem(CLAVE_USUARIO);
    this.usuario.set(null);
  }

  private leerUsuarioGuardado(): UsuarioSesion | null {
    // Al abrir la página con una sesión de ayer ya vencida, se descarta:
    // si no, la barra saludaría a alguien cuyo token el servidor rechaza.
    if (this.tokenVencido()) {
      localStorage.removeItem(CLAVE_TOKEN);
      localStorage.removeItem(CLAVE_USUARIO);
      return null;
    }
    const crudo = localStorage.getItem(CLAVE_USUARIO);
    return crudo ? (JSON.parse(crudo) as UsuarioSesion) : null;
  }
}
