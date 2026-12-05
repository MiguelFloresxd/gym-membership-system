import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Usuarios } from '../../../core/services/usuarios';
import { Auth } from '../../../core/services/auth';
import { Usuario } from '../../../core/models/usuario';
import { mensajeDeError } from '../../../core/utils/mensaje-error';
import { etiquetaRol } from '../../../core/utils/formato-usuario';

@Component({
  selector: 'app-lista-usuarios',
  imports: [RouterLink],
  templateUrl: './lista-usuarios.html',
  styleUrl: './lista-usuarios.css',
})
export class ListaUsuarios implements OnInit {
  private readonly api = inject(Usuarios);
  protected readonly auth = inject(Auth);

  protected readonly usuarios = signal<Usuario[]>([]);
  protected readonly cargando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);

  // id del usuario que se está activando o desactivando: su botón se
  // deshabilita mientras dura la petición.
  protected readonly cambiando = signal<number | null>(null);
  protected readonly etiquetaRol = etiquetaRol;

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorMensaje.set(null);
    this.api.listar().subscribe({
      next: (usuarios) => {
        this.usuarios.set(usuarios);
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  /**
   * Activa o desactiva. Si el servidor se niega (el último administrador,
   * uno mismo), el 409 trae el motivo y se muestra tal cual.
   */
  cambiarEstado(usuario: Usuario): void {
    this.cambiando.set(usuario.id);
    this.errorMensaje.set(null);

    const peticion = usuario.activo ? this.api.desactivar(usuario.id) : this.api.activar(usuario.id);

    peticion.subscribe({
      next: (actualizado) => {
        // Se reemplaza solo esa fila; no hace falta volver a pedir la lista.
        this.usuarios.update((lista) => lista.map((u) => (u.id === actualizado.id ? actualizado : u)));
        this.cambiando.set(null);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.cambiando.set(null);
      },
    });
  }

  /** true para la fila de quien está usando el sistema ahora. */
  protected esYo(usuario: Usuario): boolean {
    return usuario.id === this.auth.usuarioActual()?.id;
  }
}
