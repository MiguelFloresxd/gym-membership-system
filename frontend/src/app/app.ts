import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from './core/services/auth';
import { etiquetaRol } from './core/utils/formato-usuario';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly etiquetaRol = etiquetaRol;

  // true mientras se está en /check-in o /estacion: esas pantallas las ve el
  // socio, no recepción, y no deben mostrar el menú del sistema.
  protected readonly pantallaCompleta = toSignal(
    this.router.events.pipe(
      filter((evento) => evento instanceof NavigationEnd),
      map((evento) => ['/check-in', '/estacion'].some((ruta) => evento.urlAfterRedirects.startsWith(ruta)))
    ),
    { initialValue: false }
  );

  constructor() {
    // Al abrir la página, trae el nombre y el rol actuales de la sesión.
    this.auth.refrescarPerfil();
  }

  cerrarSesion(): void {
    this.auth.logout();
  }
}
