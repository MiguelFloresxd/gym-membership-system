import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Socios } from '../../../core/services/socios';
import { Membresias } from '../../../core/services/membresias';
import { TiposMembresia } from '../../../core/services/tipos-membresia';
import { Socio } from '../../../core/models/socio';
import { Membresia } from '../../../core/models/membresia';
import { TipoMembresia } from '../../../core/models/tipo-membresia';
import { mensajeDeError } from '../../../core/utils/mensaje-error';
import { duracion, precioSoles } from '../../../core/utils/formato-plan';
import { fechaCorta, hoy } from '../../../core/utils/formato-fecha';
import { detalleEstado, etiquetaEstado, textoSaldo } from '../../../core/utils/formato-membresia';

/**
 * /socios/:id/membresias
 * Arriba, el formulario para vender una membresía a ESTE socio.
 * Abajo, su historial. Las dos partes usan el mismo :id de la ruta.
 */
@Component({
  selector: 'app-membresias-socio',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './membresias-socio.html',
  styleUrl: './membresias-socio.css',
})
export class MembresiasSocio implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly ruta = inject(ActivatedRoute);
  private readonly apiSocios = inject(Socios);
  private readonly apiMembresias = inject(Membresias);
  private readonly apiPlanes = inject(TiposMembresia);

  private socioId = 0;

  protected readonly socio = signal<Socio | null>(null);
  protected readonly planes = signal<TipoMembresia[]>([]);
  protected readonly historial = signal<Membresia[]>([]);
  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);
  protected readonly exitoMensaje = signal<string | null>(null);

  // tipoMembresiaId y precioAcordado empiezan vacíos (null) hasta elegir un plan.
  protected readonly formulario = this.fb.group({
    tipoMembresiaId: this.fb.control<number | null>(null, Validators.required),
    fechaInicio: this.fb.nonNullable.control(hoy(), Validators.required),
    precioAcordado: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
  });

  protected readonly precioSoles = precioSoles;
  protected readonly duracion = duracion;
  protected readonly fechaCorta = fechaCorta;
  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly detalleEstado = detalleEstado;
  protected readonly textoSaldo = textoSaldo;

  constructor() {
    // Al elegir un plan, el precio se llena con el del plan. Recepción puede
    // cambiarlo después (un descuento) antes de guardar.
    this.formulario.controls.tipoMembresiaId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => {
        const plan = this.planes().find((p) => p.id === id);
        this.formulario.controls.precioAcordado.setValue(plan ? plan.precioBase : null);
      });
  }

  ngOnInit(): void {
    this.socioId = Number(this.ruta.snapshot.paramMap.get('id'));

    this.apiSocios.obtener(this.socioId).subscribe({
      next: (socio) => this.socio.set(socio),
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error, 'No se encontró el socio.'));
        this.cargando.set(false);
      },
    });

    // Solo se venden planes activos: el mismo filtro de la pantalla de planes.
    this.apiPlanes.listar('activos').subscribe({
      next: (planes) => this.planes.set(planes),
      error: (error) => this.errorMensaje.set(mensajeDeError(error)),
    });

    this.cargarHistorial();
  }

  private cargarHistorial(): void {
    this.apiMembresias.listarDeSocio(this.socioId).subscribe({
      next: (lista) => {
        this.historial.set(lista);
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  contratar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const valores = this.formulario.getRawValue();
    this.guardando.set(true);
    this.errorMensaje.set(null);
    this.exitoMensaje.set(null);

    // El "!" le dice a TypeScript que ya no son null: el formulario es válido.
    this.apiMembresias
      .contratar(this.socioId, {
        tipoMembresiaId: valores.tipoMembresiaId!,
        fechaInicio: valores.fechaInicio,
        precioAcordado: valores.precioAcordado!,
      })
      .subscribe({
        next: (nueva) => {
          // La fecha de fin no la calculó la pantalla: llegó en la respuesta.
          this.exitoMensaje.set(
            `Membresía ${nueva.planNombre} registrada: del ${fechaCorta(nueva.fechaInicio)} al ${fechaCorta(nueva.fechaFin)}.`
          );
          this.formulario.reset({ tipoMembresiaId: null, fechaInicio: hoy(), precioAcordado: null });
          this.guardando.set(false);
          this.cargarHistorial();
        },
        error: (error) => {
          this.errorMensaje.set(mensajeDeError(error));
          this.guardando.set(false);
        },
      });
  }
}
