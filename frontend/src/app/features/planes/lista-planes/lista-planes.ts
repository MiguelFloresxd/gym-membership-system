import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FiltroActivo, TiposMembresia } from '../../../core/services/tipos-membresia';
import { TipoMembresia } from '../../../core/models/tipo-membresia';
import { mensajeDeError } from '../../../core/utils/mensaje-error';
import { duracion, horarioTexto, precioSoles } from '../../../core/utils/formato-plan';

@Component({
  selector: 'app-lista-planes',
  imports: [RouterLink],
  templateUrl: './lista-planes.html',
  styleUrl: './lista-planes.css',
})
export class ListaPlanes implements OnInit {
  private readonly api = inject(TiposMembresia);

  protected readonly planes = signal<TipoMembresia[]>([]);
  protected readonly cargando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);
  protected readonly filtro = signal<FiltroActivo>('todos');

  // id del plan que se está activando o desactivando: su botón se deshabilita
  // mientras dura la petición, para que un doble clic no envíe dos PATCH.
  protected readonly cambiando = signal<number | null>(null);

  // Las funciones de formato se exponen a la plantilla como propiedades.
  protected readonly precioSoles = precioSoles;
  protected readonly duracion = duracion;
  protected readonly horarioTexto = horarioTexto;

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorMensaje.set(null);

    this.api.listar(this.filtro()).subscribe({
      next: (planes) => {
        this.planes.set(planes);
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  cambiarFiltro(filtro: FiltroActivo): void {
    if (this.filtro() === filtro) {
      return;
    }
    this.filtro.set(filtro);
    this.cargar();
  }

  // PATCH solo con { activo }. Es la única modificación parcial del plan:
  // nombre, precio, meses y horario se editan juntos, con PUT.
  alternarActivo(plan: TipoMembresia): void {
    this.cambiando.set(plan.id);
    this.errorMensaje.set(null);

    this.api.cambiarActivo(plan.id, !plan.activo).subscribe({
      next: () => {
        this.cambiando.set(null);
        this.cargar();
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.cambiando.set(null);
      },
    });
  }
}
