import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { Membresias } from '../../../core/services/membresias';
import { EstadoMembresia, Membresia } from '../../../core/models/membresia';
import { mensajeDeError } from '../../../core/utils/mensaje-error';
import { precioSoles } from '../../../core/utils/formato-plan';
import { fechaCorta } from '../../../core/utils/formato-fecha';
import { detalleEstado, etiquetaEstado, textoSaldo } from '../../../core/utils/formato-membresia';

// undefined = pestaña "Todas" (no se envía ?estado=)
type Filtro = EstadoMembresia | undefined;

@Component({
  selector: 'app-lista-membresias',
  imports: [RouterLink],
  templateUrl: './lista-membresias.html',
  styleUrl: './lista-membresias.css',
})
export class ListaMembresias implements OnInit {
  private readonly api = inject(Membresias);

  protected readonly membresias = signal<Membresia[]>([]);
  protected readonly cargando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);
  protected readonly filtro = signal<Filtro>(undefined);
  protected readonly cambiando = signal<number | null>(null);

  // Las pestañas salen de un arreglo: agregar un estado es agregar una línea.
  protected readonly pestanas: { filtro: Filtro; texto: string }[] = [
    { filtro: undefined, texto: 'Todas' },
    { filtro: 'vigente', texto: 'Vigentes' },
    { filtro: 'por-vencer', texto: 'Por vencer' },
    { filtro: 'vencida', texto: 'Vencidas' },
    { filtro: 'congelada', texto: 'Congeladas' },
  ];

  protected readonly precioSoles = precioSoles;
  protected readonly fechaCorta = fechaCorta;
  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly detalleEstado = detalleEstado;
  protected readonly textoSaldo = textoSaldo;

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorMensaje.set(null);

    this.api.listar(this.filtro()).subscribe({
      next: (lista) => {
        this.membresias.set(lista);
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  cambiarFiltro(filtro: Filtro): void {
    if (this.filtro() === filtro) {
      return;
    }
    this.filtro.set(filtro);
    this.cargar();
  }

  // Congelar y descongelar comparten todo menos el método del servicio:
  // se elige cuál llamar y el resto es igual.
  alternarCongelada(m: Membresia): void {
    const peticion: Observable<Membresia> =
      m.estado === 'congelada' ? this.api.descongelar(m.id) : this.api.congelar(m.id);

    this.cambiando.set(m.id);
    this.errorMensaje.set(null);

    peticion.subscribe({
      next: () => {
        this.cambiando.set(null);
        this.cargar();
      },
      error: (error) => {
        // Aquí llega el 409 de "una membresía vencida no se puede congelar".
        this.errorMensaje.set(mensajeDeError(error));
        this.cambiando.set(null);
      },
    });
  }
}
