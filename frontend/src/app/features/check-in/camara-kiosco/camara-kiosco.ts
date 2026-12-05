import {
  Component, ElementRef, OnDestroy, afterNextRender, computed, effect, inject, input, output, signal, viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Ingresos } from '../../../core/services/ingresos';
import { EstadoRostros, NoReconocido, ResultadoCheckIn } from '../../../core/models/ingreso';
import { MotorFacial } from '../../../core/vision/motor-facial';
import { Analisis } from '../../../core/vision/facial';
import { OPCIONES_POR_DEFECTO, OpcionesFacial, guardarOpciones, leerOpciones } from '../../../core/vision/opciones-facial';
import { dibujarCaras } from '../../../core/vision/dibujo';

/**
 * La cámara del kiosco: un visor pequeño en una esquina, una línea de
 * diagnóstico y el reconocimiento. Cuando el servidor reconoce a alguien,
 * avisa al check-in con el MISMO resultado que si hubiera marcado con DNI.
 *
 * Ctrl+D abre el panel de la cámara de ESTE equipo (como en el original).
 */
@Component({
  selector: 'app-camara-kiosco',
  imports: [FormsModule],
  templateUrl: './camara-kiosco.html',
  styleUrl: './camara-kiosco.css',
  host: { '(document:keydown)': 'alPresionarTecla($event)' },
})
export class CamaraKiosco implements OnDestroy {
  private readonly motor = inject(MotorFacial);
  private readonly ingresos = inject(Ingresos);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly lienzo = viewChild<ElementRef<HTMLCanvasElement>>('lienzo');

  /** El check-in lo pausa mientras muestra un resultado o procesa un DNI. */
  readonly pausado = input(false);
  readonly reconocido = output<ResultadoCheckIn>();

  protected readonly opciones = signal<OpcionesFacial>(leerOpciones());
  protected readonly panelAbierto = signal(false);
  protected readonly camaras = signal<MediaDeviceInfo[]>([]);
  protected readonly camaraLista = signal(false);
  protected readonly errorCamara = signal<string | null>(null);
  protected readonly analisis = signal<Analisis | null>(null);
  protected readonly ultimoParecido = signal<number | null>(null);
  protected readonly base = signal<EstadoRostros | null>(null);

  // El primer obstáculo real, en orden (DescribirEstado del original).
  protected readonly estadoTexto = computed(() => {
    if (!this.opciones().activo) return 'Reconocimiento facial apagado (Ctrl+D)';
    if (this.errorCamara()) return 'Cámara no disponible — ingreso solo por DNI';
    if (this.motor.estado() === 'cargando' || !this.camaraLista()) return 'Cámara iniciando…';
    if (this.motor.estado() === 'error') return 'Modelos no disponibles — ingreso solo por DNI';
    if (this.base()?.sociosConRostro === 0) return 'Sin rostros registrados — nadie puede ser reconocido';
    if (this.pausado()) return 'Mostrando resultado';
    const a = this.analisis();
    if (!a) return 'Cámara activa';
    switch (a.motivo) {
      case 'sin-rostro': return 'Cámara activa — sin rostro en cuadro';
      case 'fuera-de-cuadro': return 'Rostro cortado — ubícate dentro del cuadro';
      case 'muy-lejos': return 'Rostro muy pequeño — acércate';
      case 'de-perfil': return 'Mira de frente a la cámara';
      default: return this.ultimoParecido() !== null ? 'Rostro detectado — no coincide con ningún socio' : 'Reconociendo…';
    }
  });

  // Los números crudos: convierten "no me reconoce" en una causa concreta.
  protected readonly diagnostico = computed(() => {
    const a = this.analisis();
    const b = this.base();
    const partes = [`rostros en base ${b?.sociosConRostro ?? '–'}`];
    if (a) {
      partes.push(`detectados ${a.caras.length}`);
      partes.push(`ancho ${a.anchoRelativo.toFixed(2)}/${this.opciones().fraccionMinima.toFixed(2)}`);
      partes.push(`análisis ${Math.round(a.milisegundos)} ms`);
    }
    const p = this.ultimoParecido();
    if (p !== null && b) partes.push(`parecido ${p.toFixed(2)}/${b.umbral.toFixed(2)}`);
    return partes.join(' · ');
  });

  private temporizador?: ReturnType<typeof setTimeout>;
  private consultando = false;
  private activo = true;
  private refrescoBase?: ReturnType<typeof setInterval>;

  constructor() {
    afterNextRender(() => void this.encender());
    // Al volver de un resultado, se olvida el parecido de antes.
    effect(() => { if (this.pausado()) this.ultimoParecido.set(null); });
  }

  ngOnDestroy(): void {
    this.activo = false;
    this.apagar();
  }

  private async encender(): Promise<void> {
    this.apagar();
    this.errorCamara.set(null);
    this.camaraLista.set(false);
    if (!this.opciones().activo || !this.activo) return;

    this.cargarBase();
    this.refrescoBase = setInterval(() => this.cargarBase(), 30000);

    try {
      await this.motor.iniciar();
      await this.motor.abrirCamara(this.video()!.nativeElement, this.opciones().camaraId);
      this.camaraLista.set(true);
      this.camaras.set(await this.motor.camaras());
      this.programar();
    } catch (error) {
      // Sin cámara (no hay, otro programa la usa, permiso negado o página
      // no segura) el kiosco sigue funcionando por DNI.
      this.errorCamara.set(error instanceof Error ? error.message : String(error));
    }
  }

  private apagar(): void {
    clearTimeout(this.temporizador);
    clearInterval(this.refrescoBase);
    this.motor.cerrarCamara();
  }

  private cargarBase(): void {
    this.ingresos.estadoRostros().subscribe({ next: (b) => this.base.set(b), error: () => this.base.set(null) });
  }

  /** Un ciclo cada intervaloEscaneoMs; el siguiente se programa al terminar este. */
  private programar(): void {
    clearTimeout(this.temporizador);
    if (!this.activo) return;
    this.temporizador = setTimeout(() => void this.ciclo(), this.opciones().intervaloEscaneoMs);
  }

  private async ciclo(): Promise<void> {
    const video = this.video()?.nativeElement;
    if (video && !this.pausado() && !this.panelAbierto() && !this.consultando) {
      const o = this.opciones();
      const a = await this.motor.analizar(video, { fraccionMinima: o.fraccionMinima, frontalidadMinima: o.frontalidadMinima, conRecorte: false });
      if (a) {
        this.analisis.set(a);
        this.dibujar(a);
        if (a.vector && !this.pausado()) this.consultar(a.vector);
      }
    }
    this.programar();
  }

  /** Pregunta al servidor de quién es la cara. Solo una consulta a la vez. */
  private consultar(vector: number[]): void {
    this.consultando = true;
    this.ingresos.reconocer(vector).subscribe({
      next: (resultado) => {
        this.consultando = false;
        this.ultimoParecido.set(null);
        this.reconocido.emit(resultado);
      },
      error: (error: HttpErrorResponse) => {
        this.consultando = false;
        if (error.status === 404) {
          // Nadie se parece lo suficiente: no se muestra «ACCESO DENEGADO»,
          // solo se anota en el diagnóstico. Puede marcar con DNI.
          const cuerpo = error.error as NoReconocido;
          this.ultimoParecido.set(cuerpo?.parecido ?? 0);
        } else {
          this.errorCamara.set(error.error?.mensaje ?? 'No se pudo consultar el rostro');
        }
      },
    });
  }

  private dibujar(a: Analisis): void {
    const lienzo = this.lienzo()?.nativeElement;
    if (lienzo) dibujarCaras(lienzo, a, a.motivo === 'ok' ? '#2dd4bf' : '#ffc857');
  }

  // ------------------------------------------------------------ panel Ctrl+D

  alPresionarTecla(evento: KeyboardEvent): void {
    if (evento.ctrlKey && !evento.altKey && evento.key.toLowerCase() === 'd') {
      evento.preventDefault(); // en el navegador, Ctrl+D es "agregar a favoritos"
      this.panelAbierto.update((abierto) => !abierto);
    }
  }

  protected cambiar<K extends keyof OpcionesFacial>(campo: K, valor: OpcionesFacial[K]): void {
    this.opciones.update((o) => ({ ...o, [campo]: valor }));
  }

  protected guardar(): void {
    guardarOpciones(this.opciones());
    this.panelAbierto.set(false);
    void this.encender(); // con la cámara o los valores nuevos
  }

  protected restablecer(): void {
    this.opciones.set({ ...OPCIONES_POR_DEFECTO });
  }
}
