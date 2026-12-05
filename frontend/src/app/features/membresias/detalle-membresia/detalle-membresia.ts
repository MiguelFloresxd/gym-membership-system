import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Membresias } from '../../../core/services/membresias';
import { Pagos } from '../../../core/services/pagos';
import { Auth } from '../../../core/services/auth';
import { Membresia } from '../../../core/models/membresia';
import { MetodoPago, Pago } from '../../../core/models/pago';
import { mensajeDeError } from '../../../core/utils/mensaje-error';
import { precioSoles } from '../../../core/utils/formato-plan';
import { fechaCorta, hoy } from '../../../core/utils/formato-fecha';
import { detalleEstado, etiquetaEstado, textoSaldo } from '../../../core/utils/formato-membresia';

/**
 * /membresias/:id
 * Una membresía con su saldo, el formulario para cobrar y la lista de pagos.
 */
@Component({
  selector: 'app-detalle-membresia',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './detalle-membresia.html',
  styleUrl: './detalle-membresia.css',
})
export class DetalleMembresia implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly ruta = inject(ActivatedRoute);
  private readonly apiMembresias = inject(Membresias);
  private readonly apiPagos = inject(Pagos);
  protected readonly auth = inject(Auth);

  private id = 0;

  protected readonly membresia = signal<Membresia | null>(null);
  protected readonly pagos = signal<Pago[]>([]);
  protected readonly guardando = signal(false);
  protected readonly borrando = signal<number | null>(null);
  protected readonly errorMensaje = signal<string | null>(null);

  // Porcentaje pagado para la barra (0 a 100). Si pagó de más, la barra
  // se queda en 100: no puede salirse de su caja.
  protected readonly porcentaje = computed(() => {
    const m = this.membresia();
    if (!m || m.precioAcordado === 0) return 100;
    return Math.min(100, Math.round((m.totalPagado / m.precioAcordado) * 100));
  });

  protected readonly metodos: { valor: MetodoPago; texto: string }[] = [
    { valor: 'efectivo', texto: 'Efectivo' },
    { valor: 'yape', texto: 'Yape' },
    { valor: 'tarjeta', texto: 'Tarjeta' },
    { valor: 'transferencia', texto: 'Transferencia' },
  ];

  protected readonly formulario = this.fb.group({
    monto: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    metodo: this.fb.nonNullable.control<MetodoPago>('efectivo'),
    fechaPago: this.fb.nonNullable.control(hoy(), Validators.required),
  });

  protected readonly hoy = hoy();
  protected readonly precioSoles = precioSoles;
  protected readonly fechaCorta = fechaCorta;
  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly detalleEstado = detalleEstado;
  protected readonly textoSaldo = textoSaldo;

  ngOnInit(): void {
    this.id = Number(this.ruta.snapshot.paramMap.get('id'));
    this.cargar();
  }

  // Después de cada pago o borrado se vuelve a pedir TODO: la membresía
  // (para el saldo, que calcula el servidor) y la lista de pagos.
  private cargar(): void {
    this.apiMembresias.obtener(this.id).subscribe({
      next: (m) => {
        this.membresia.set(m);
        // Se sugiere cobrar lo que falta. Si no debe nada, el campo queda vacío.
        this.formulario.controls.monto.setValue(m.saldoPendiente > 0 ? m.saldoPendiente : null);
      },
      error: (error) => this.errorMensaje.set(mensajeDeError(error, 'No se encontró la membresía.')),
    });

    this.apiPagos.listar(this.id).subscribe({
      next: (lista) => this.pagos.set(lista),
      error: (error) => this.errorMensaje.set(mensajeDeError(error)),
    });
  }

  registrar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const valores = this.formulario.getRawValue();
    this.guardando.set(true);
    this.errorMensaje.set(null);

    this.apiPagos
      .registrar(this.id, { monto: valores.monto!, metodo: valores.metodo, fechaPago: valores.fechaPago })
      .subscribe({
        next: () => {
          this.formulario.reset({ monto: null, metodo: 'efectivo', fechaPago: hoy() });
          this.guardando.set(false);
          this.cargar();
        },
        error: (error) => {
          this.errorMensaje.set(mensajeDeError(error));
          this.guardando.set(false);
        },
      });
  }

  eliminar(pago: Pago): void {
    // Borrado físico: no hay papelera de donde recuperarlo, por eso se pregunta.
    if (!confirm(`¿Borrar el pago de ${precioSoles(pago.monto)} del ${fechaCorta(pago.fechaPago)}? No se puede deshacer.`)) {
      return;
    }

    this.borrando.set(pago.id);
    this.apiPagos.eliminar(pago.id).subscribe({
      next: () => {
        this.borrando.set(null);
        this.cargar();
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.borrando.set(null);
      },
    });
  }
}
