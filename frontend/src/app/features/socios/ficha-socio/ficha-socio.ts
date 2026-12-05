import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Socios } from '../../../core/services/socios';
import { FichaSocio as Ficha, SesionFicha } from '../../../core/models/ficha-socio';
import { NOMBRES_EJERCICIO } from '../../../core/models/estacion';
import { fechaCorta } from '../../../core/utils/formato-fecha';
import { detalleEstado, etiquetaEstado, textoSaldo } from '../../../core/utils/formato-membresia';
import { precioSoles } from '../../../core/utils/formato-plan';
import { etiquetaMotivo } from '../../../core/utils/formato-reporte';
import { mensajeDeError } from '../../../core/utils/mensaje-error';

/**
 * /socios/:id/ficha: todo lo de un socio en una pantalla.
 * Una sola petición (GET /api/socios/:id/ficha): el backend junta los datos,
 * la membresía que evalúa el check-in, la deuda y los últimos ingresos.
 * No reemplaza a Editar ni a Membresías: lleva a ellas.
 */
@Component({
  selector: 'app-ficha-socio',
  imports: [RouterLink],
  templateUrl: './ficha-socio.html',
  styleUrl: './ficha-socio.css',
})
export class FichaSocio implements OnInit {
  private readonly api = inject(Socios);
  private readonly ruta = inject(ActivatedRoute);

  protected readonly ficha = signal<Ficha | null>(null);
  protected readonly cargando = signal(true);
  protected readonly errorMensaje = signal<string | null>(null);
  protected readonly borrando = signal(false);
  protected readonly errorRostro = signal<string | null>(null);

  // Funciones de formato usadas en la plantilla.
  protected readonly fechaCorta = fechaCorta;
  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly detalleEstado = detalleEstado;
  protected readonly textoSaldo = textoSaldo;
  protected readonly precioSoles = precioSoles;
  protected readonly etiquetaMotivo = etiquetaMotivo;

  ngOnInit(): void {
    const id = Number(this.ruta.snapshot.paramMap.get('id'));
    this.api.ficha(id).subscribe({
      next: (ficha) => {
        this.ficha.set(ficha);
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error, 'No se encontró el socio.'));
        this.cargando.set(false);
      },
    });
  }

  /** Borra las muestras y la foto. El socio vuelve a marcar solo con su DNI. */
  protected borrarRostro(f: Ficha): void {
    if (!confirm(`¿Borrar el rostro de ${f.socio.nombreCompleto}? Tendrá que marcar con su DNI hasta que se registre de nuevo.`)) {
      return;
    }
    this.borrando.set(true);
    this.errorRostro.set(null);
    this.api.borrarRostro(f.socio.id).subscribe({
      next: () => {
        this.ficha.set({ ...f, foto: null, tieneRostro: false });
        this.borrando.set(false);
      },
      error: (error) => {
        this.errorRostro.set(mensajeDeError(error));
        this.borrando.set(false);
      },
    });
  }

  /** El último ingreso PERMITIDO de la lista (la lista trae también los denegados). */
  protected ultimoIngreso(f: Ficha): string {
    const ultimo = f.ingresos.find((i) => i.resultado === 'permitido');
    return ultimo ? `${fechaCorta(ultimo.fecha)} a las ${ultimo.hora}` : 'Sin ingresos todavía';
  }

  /** «Sentadilla 12 + 10 · Curl 12»: las series agrupadas por ejercicio, en orden. */
  protected resumenSeries(s: SesionFicha): string {
    const grupos: { nombre: string; reps: number[] }[] = [];
    for (const serie of s.series) {
      const nombre = NOMBRES_EJERCICIO[serie.ejercicio];
      const ultimo = grupos.at(-1);
      if (ultimo?.nombre === nombre) ultimo.reps.push(serie.repeticiones);
      else grupos.push({ nombre, reps: [serie.repeticiones] });
    }
    return grupos.map((g) => `${g.nombre} ${g.reps.join(' + ')}`).join(' · ');
  }

  protected repeticiones(s: SesionFicha): number {
    return s.series.reduce((t, x) => t + x.repeticiones, 0);
  }

  protected porcentajeBien(s: SesionFicha): string {
    const total = this.repeticiones(s);
    const bien = s.series.reduce((t, x) => t + x.correctas, 0);
    return total ? `${Math.round((bien / total) * 100)} %` : '—';
  }

  protected duracion(segundos: number): string {
    const m = Math.floor(segundos / 60);
    return m > 0 ? `${m} min ${segundos % 60} s` : `${segundos} s`;
  }
}
