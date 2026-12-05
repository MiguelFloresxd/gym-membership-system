import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TiposMembresia } from '../../../core/services/tipos-membresia';
import { DatosTipoMembresia, TipoMembresia } from '../../../core/models/tipo-membresia';
import { mensajeDeError } from '../../../core/utils/mensaje-error';

/**
 * Validador de GRUPO: mira dos campos a la vez. Un validador normal solo ve
 * su propio campo y no puede saber si el inicio es anterior al fin.
 * Con el formato "HH:MM", comparar como texto equivale a comparar horas
 * (la misma idea que usa el controlador del backend).
 */
function horarioCoherente(grupo: AbstractControl): ValidationErrors | null {
  const inicio = grupo.get('horarioInicio')?.value as string;
  const fin = grupo.get('horarioFin')?.value as string;
  return inicio && fin && inicio >= fin ? { horarioIncoherente: true } : null;
}

/**
 * Atiende /planes/nuevo (POST) y /planes/:id (GET + PUT).
 * A diferencia del editor de socios, aquí NO se calcula qué cambió:
 * PUT reemplaza el plan entero, así que siempre se envían los cinco campos.
 */
@Component({
  selector: 'app-editor-plan',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './editor-plan.html',
  styleUrl: './editor-plan.css',
})
export class EditorPlan implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(TiposMembresia);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);

  protected readonly id = signal<number | null>(null);
  protected readonly esEdicion = computed(() => this.id() !== null);
  protected readonly plan = signal<TipoMembresia | null>(null);
  protected readonly cargando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);

  // precioBase y meses son números: <input type="number"> entrega number,
  // o null si el campo queda vacío. Por eso se declaran como number | null.
  protected readonly formulario = this.fb.group(
    {
      nombre: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(80)]),
      precioBase: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
      meses: this.fb.control<number | null>(1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]),
      horarioInicio: this.fb.nonNullable.control(''),
      horarioFin: this.fb.nonNullable.control(''),
    },
    { validators: horarioCoherente },
  );

  ngOnInit(): void {
    const parametro = this.ruta.snapshot.paramMap.get('id');
    if (parametro === null) {
      return; // /planes/nuevo
    }
    const id = Number(parametro);
    this.id.set(id);
    this.cargar(id);
  }

  private cargar(id: number): void {
    this.cargando.set(true);
    this.api.obtener(id).subscribe({
      next: (plan) => {
        this.plan.set(plan);
        this.formulario.setValue({
          nombre: plan.nombre,
          precioBase: plan.precioBase,
          meses: plan.meses,
          // Sin horario llega null; el <input type="time"> trabaja con texto.
          horarioInicio: plan.horarioInicio ?? '',
          horarioFin: plan.horarioFin ?? '',
        });
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error, 'No se encontró el plan.'));
        this.cargando.set(false);
      },
    });
  }

  guardar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const valores = this.formulario.getRawValue();
    const datos: DatosTipoMembresia = {
      nombre: valores.nombre.trim(),
      precioBase: valores.precioBase ?? 0,
      meses: valores.meses ?? 1,
      // Un horario vacío viaja como null: "sin restricción".
      horarioInicio: valores.horarioInicio || null,
      horarioFin: valores.horarioFin || null,
    };

    this.errorMensaje.set(null);
    this.guardando.set(true);

    const id = this.id();
    const peticion = id === null ? this.api.crear(datos) : this.api.reemplazar(id, datos);

    peticion.subscribe({
      next: () => this.router.navigate(['/planes']),
      error: (error) => {
        // Aquí llega el 409 del nombre repetido, con el texto del backend.
        this.errorMensaje.set(mensajeDeError(error));
        this.guardando.set(false);
      },
    });
  }
}
