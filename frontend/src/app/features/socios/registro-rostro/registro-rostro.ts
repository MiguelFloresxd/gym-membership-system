import { Component, ElementRef, OnDestroy, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Socios } from '../../../core/services/socios';
import { MotorFacial } from '../../../core/vision/motor-facial';
import { MotivoFacial } from '../../../core/vision/facial';
import { dibujarCaras } from '../../../core/vision/dibujo';
import { MENSAJES_MOTIVO, leerOpciones } from '../../../core/vision/opciones-facial';
import { mensajeDeError } from '../../../core/utils/mensaje-error';

/** En qué va el registro. Cada estado tiene su color en el marco. */
type Estado = 'preparando' | 'capturando' | 'guardando' | 'completado' | 'limite' | 'duplicado' | 'inconsistente' | 'error';

/**
 * /socios/:id/rostro — registra el rostro del socio, con recepción presente.
 * Pide N muestras VÁLIDAS seguidas (de frente, cerca, dentro del cuadro) con
 * un mínimo de tiempo entre una y otra, y las manda juntas al servidor, que
 * revisa que sean de la misma persona y que no estén a nombre de otro socio.
 * Es el RegistroFacialViewModel del sistema original.
 */
@Component({
  selector: 'app-registro-rostro',
  imports: [RouterLink],
  templateUrl: './registro-rostro.html',
  styleUrl: './registro-rostro.css',
})
export class RegistroRostro implements OnDestroy {
  private readonly motor = inject(MotorFacial);
  private readonly socios = inject(Socios);
  private readonly router = inject(Router);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly lienzo = viewChild<ElementRef<HTMLCanvasElement>>('lienzo');

  protected readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  protected readonly opciones = leerOpciones();
  protected readonly nombre = signal('');
  protected readonly estado = signal<Estado>('preparando');
  protected readonly principal = signal('Preparando la cámara…');
  protected readonly secundario = signal('La primera vez se descargan los modelos (unos segundos)');
  protected readonly tomadas = signal(0);
  protected readonly flash = signal<number | null>(null);
  protected readonly puntos = Array.from({ length: this.opciones.muestras }, (_, i) => i);

  private muestras: number[][] = [];
  private foto: string | null = null;
  private inicio = 0;
  private ultimaMuestra = 0;
  private temporizador?: ReturnType<typeof setTimeout>;
  private activo = true;

  constructor() {
    this.socios.obtener(this.id).subscribe({ next: (s) => this.nombre.set(s.nombreCompleto) });
    afterNextRender(() => void this.preparar());
  }

  ngOnDestroy(): void {
    this.activo = false;
    clearTimeout(this.temporizador);
    this.motor.cerrarCamara();
  }

  private async preparar(): Promise<void> {
    this.estado.set('preparando');
    this.principal.set('Preparando la cámara…');
    try {
      await this.motor.iniciar();
      await this.motor.abrirCamara(this.video()!.nativeElement, this.opciones.camaraId);
      this.empezar();
    } catch (error) {
      this.terminar('error', 'No se pudo abrir la cámara', error instanceof Error ? error.message : String(error));
    }
  }

  /** «Intentar de nuevo»: si la cámara nunca abrió, la vuelve a abrir. */
  protected reintentar(): void {
    if (this.video()?.nativeElement.srcObject) this.empezar();
    else void this.preparar();
  }

  /** Arranca desde cero. */
  private empezar(): void {
    this.muestras = [];
    this.foto = null;
    this.tomadas.set(0);
    this.inicio = Date.now();
    this.ultimaMuestra = 0;
    this.estado.set('capturando');
    this.principal.set('Ubícate frente a la cámara');
    this.secundario.set('Buscando tu rostro');
    this.programar();
  }

  private programar(): void {
    clearTimeout(this.temporizador);
    if (this.activo) this.temporizador = setTimeout(() => void this.ciclo(), this.opciones.intervaloCapturaMs);
  }

  private async ciclo(): Promise<void> {
    if (this.estado() !== 'capturando') return;

    // Se acabó el tiempo sin juntar todas las muestras.
    if (Date.now() - this.inicio > this.opciones.segundosLimiteRegistro * 1000) {
      this.terminar('limite', 'No pudimos capturar tu rostro', 'Puedes intentarlo de nuevo o seguir usando tu DNI.');
      return;
    }

    const a = await this.motor.analizar(this.video()!.nativeElement, {
      fraccionMinima: this.opciones.fraccionMinima,
      frontalidadMinima: this.opciones.frontalidadMinima,
      conRecorte: true,
    });

    if (a && this.estado() === 'capturando') {
      dibujarCaras(this.lienzo()!.nativeElement, a, a.motivo === 'ok' ? '#c6ff3d' : '#ffc04d');

      if (!a.vector) {
        this.avisar(a.motivo);
      } else if (Date.now() - this.ultimaMuestra < this.opciones.espacioEntreMuestrasMs) {
        // Sin espacio entre muestras saldrían cinco copias del mismo instante.
        this.principal.set('Casi listo');
        this.secundario.set('Mantente así un momento');
      } else {
        this.tomar(a.vector, a.recorte);
      }
    }
    if (this.estado() === 'capturando') this.programar();
  }

  private avisar(motivo: MotivoFacial): void {
    const [principal, secundario] = MENSAJES_MOTIVO[motivo];
    this.principal.set(principal);
    this.secundario.set(secundario);
  }

  private tomar(vector: number[], recorte: string | null): void {
    this.muestras.push(vector);
    this.foto = recorte ?? this.foto; // la última buena será la foto de la ficha
    this.ultimaMuestra = Date.now();
    this.tomadas.set(this.muestras.length);
    this.principal.set('Perfecto, no te muevas');
    this.secundario.set(`Muestra ${this.muestras.length} de ${this.opciones.muestras}`);

    // Destello con el número: confirma cada muestra sin tener que leer.
    this.flash.set(this.muestras.length);
    setTimeout(() => this.flash.set(null), 150);

    if (this.muestras.length >= this.opciones.muestras) this.guardar();
  }

  private guardar(): void {
    clearTimeout(this.temporizador);
    this.estado.set('guardando');
    this.principal.set('Guardando');
    this.secundario.set('Un momento');

    this.socios.registrarRostro(this.id, this.muestras, this.foto).subscribe({
      next: () => {
        this.terminar('completado', 'Registro facial completado', 'La próxima vez no necesitará su DNI');
        setTimeout(() => this.router.navigate(['/socios', this.id, 'ficha']), 1400);
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 409) this.terminar('duplicado', 'Este rostro ya está registrado', mensajeDeError(error));
        else if (error.status === 422) this.terminar('inconsistente', 'Las capturas no coinciden entre sí',
          'Parece que más de una persona apareció frente a la cámara. Intenta de nuevo, solo el socio en el cuadro.');
        else this.terminar('error', 'No se pudo guardar el registro facial', mensajeDeError(error));
      },
    });
  }

  private terminar(estado: Estado, principal: string, secundario: string): void {
    clearTimeout(this.temporizador);
    this.estado.set(estado);
    this.principal.set(principal);
    this.secundario.set(secundario);
  }
}
