import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfiguracionApi } from '../../../core/services/configuracion';
import { Configuracion, DatosConfiguracion } from '../../../core/models/configuracion';
import { validarRuc } from '../../../core/utils/ruc';
import { fechaCorta, hoy, sumarDias } from '../../../core/utils/formato-fecha';
import { mensajeDeError } from '../../../core/utils/mensaje-error';

// Los cuatro textos; los dos números se comparan aparte.
const TEXTOS = ['nombreGimnasio', 'domicilio', 'telefono', 'ruc'] as const;
const NUMEROS = ['diasAviso', 'minutosEspera', 'umbralRostro'] as const;

/**
 * /configuracion: una sola pantalla, sin lista ni :id, porque la
 * configuración es una sola fila. Solo la abre el administrador.
 * Dos partes: los datos del gimnasio y las reglas que el sistema usa al
 * decidir (cuándo una membresía está «por vencer» y cuánto esperar entre
 * dos marcaciones del mismo socio).
 */
@Component({
  selector: 'app-editor-configuracion',
  imports: [ReactiveFormsModule],
  templateUrl: './editor-configuracion.html',
  styleUrl: './editor-configuracion.css',
})
export class EditorConfiguracion implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ConfiguracionApi);

  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);
  protected readonly exito = signal(false);
  protected readonly ultimoCambio = signal<string | null>(null);

  // Los mismos límites que el backend y el CHECK de la tabla.
  protected readonly formulario = this.fb.nonNullable.group({
    nombreGimnasio: ['', [Validators.required, Validators.maxLength(150)]],
    domicilio: ['', [Validators.maxLength(250)]],
    telefono: ['', [Validators.maxLength(30)]],
    ruc: ['', [validarRuc]], // validador propio: ver core/utils/ruc.ts
    diasAviso: [5, [Validators.required, Validators.min(0), Validators.max(60), Validators.pattern(/^\d+$/)]],
    minutosEspera: [30, [Validators.required, Validators.min(0), Validators.max(240), Validators.pattern(/^\d+$/)]],
    // Decimal con hasta 3 cifras: 0.363 es el valor recomendado por los autores del modelo.
    umbralRostro: [0.363, [Validators.required, Validators.min(0.2), Validators.max(0.8), Validators.pattern(/^0?\.\d{1,3}$/)]],
  });

  // Lo que está guardado en la base: contra esto se comparan los cambios.
  private original: Configuracion | null = null;

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.cargando.set(true);
    this.api.obtener().subscribe({
      next: (configuracion) => {
        this.ponerEnFormulario(configuracion);
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error, 'No se pudo cargar la configuración.'));
        this.cargando.set(false);
      },
    });
  }

  private ponerEnFormulario(c: Configuracion): void {
    this.original = c;
    // reset() y no patchValue(): además de los valores, deja el formulario
    // "sin tocar", así los mensajes de error no aparecen al cargar.
    this.formulario.reset({
      nombreGimnasio: c.nombreGimnasio,
      domicilio: c.domicilio ?? '',
      telefono: c.telefono ?? '',
      ruc: c.ruc ?? '',
      diasAviso: c.diasAviso,
      minutosEspera: c.minutosEspera,
      umbralRostro: c.umbralRostro,
    });
    this.ultimoCambio.set(
      c.actualizadoEn ? `${fechaCorta(c.actualizadoEn)} ${c.actualizadoEn.slice(11)} · ${c.actualizadoPor ?? '—'}` : null
    );
  }

  /** Solo los campos distintos de lo guardado. Vacío = no hay nada que guardar. */
  protected cambios(): Partial<DatosConfiguracion> {
    const valores = this.formulario.getRawValue();
    const cambios: Partial<DatosConfiguracion> = {};
    if (!this.original) return cambios;

    for (const campo of TEXTOS) {
      const nuevo = valores[campo].trim();
      if (nuevo !== (this.original[campo] ?? '')) {
        // Opcional vacío -> null. El nombre vacío no llega aquí: lo frena el formulario.
        (cambios as Record<string, string | null>)[campo] = nuevo === '' ? null : nuevo;
      }
    }

    for (const campo of NUMEROS) {
      const nuevo = Number(valores[campo]);
      if (nuevo !== this.original[campo]) cambios[campo] = nuevo;
    }

    return cambios;
  }

  protected hayCambios(): boolean {
    return Object.keys(this.cambios()).length > 0;
  }

  guardar(): void {
    this.exito.set(false);
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const cambios = this.cambios();
    if (Object.keys(cambios).length === 0) {
      this.errorMensaje.set('No hay cambios que guardar.');
      return;
    }

    this.errorMensaje.set(null);
    this.guardando.set(true);

    this.api.actualizar(cambios).subscribe({
      next: (configuracion) => {
        // Lo que respondió el servidor pasa a ser lo "guardado".
        this.ponerEnFormulario(configuracion);
        this.exito.set(true);
        this.guardando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.guardando.set(false);
      },
    });
  }

  /** Deshacer = volver a lo guardado. No hace falta pedirlo otra vez al servidor. */
  descartar(): void {
    if (this.original) this.ponerEnFormulario(this.original);
    this.errorMensaje.set(null);
    this.exito.set(false);
  }

  // ---- Ejemplos que se recalculan mientras se escribe ----

  /** «Una membresía que vence el 27/11 aparece por vencer desde el 22/11.» */
  protected ejemploAviso(): string {
    const dias = Number(this.formulario.controls.diasAviso.value);
    if (!Number.isInteger(dias) || dias < 0 || dias > 60) return '';
    const vence = sumarDias(hoy(), 14);
    if (dias === 0) return `Una membresía que vence el ${fechaCorta(vence)} aparece «por vencer» solo ese mismo día.`;
    return `Una membresía que vence el ${fechaCorta(vence)} aparece «por vencer» desde el ${fechaCorta(sumarDias(vence, -dias))}.`;
  }

  /** «Si un socio marca a las 07:00, otra marcación antes de las 07:30 no se guarda.» */
  protected ejemploEspera(): string {
    const minutos = Number(this.formulario.controls.minutosEspera.value);
    if (!Number.isInteger(minutos) || minutos < 0 || minutos > 240) return '';
    if (minutos === 0) return 'Cada marcación se guarda, aunque el socio marque dos veces seguidas.';
    const total = 7 * 60 + minutos;
    const hora = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    return `Si un socio marca a las 07:00, otra marcación antes de las ${hora} lo deja pasar pero no se guarda.`;
  }

  /** Qué significa el umbral para el kiosco, en palabras. */
  protected ejemploUmbral(): string {
    const u = Number(this.formulario.controls.umbralRostro.value);
    if (!(u >= 0.2 && u <= 0.8)) return '';
    if (u < 0.33) return 'Muy permisivo: reconoce rápido, pero dos personas parecidas podrían confundirse.';
    if (u <= 0.4) return 'Equilibrado: el punto recomendado para la mayoría de cámaras.';
    if (u <= 0.5) return 'Estricto: casi nunca confunde, pero a veces pedirá mirar de frente o marcar con DNI.';
    return 'Muy estricto: muchos socios tendrán que marcar con su DNI.';
  }
}
