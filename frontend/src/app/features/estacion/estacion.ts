import { Component, ElementRef, OnDestroy, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Auth } from '../../core/services/auth';
import { CredencialEstacion } from '../../core/services/credencial-estacion';
import { Estacion as EstacionApi } from '../../core/services/estacion';
import { UnityPuente } from '../../core/services/unity-puente';
import { MotorFacial } from '../../core/vision/motor-facial';
import { MotorPose } from '../../core/vision/motor-pose';
import { corregirLados, puntosAvatar } from '../../core/vision/pose';
import { dibujarEsqueleto } from '../../core/vision/dibujo-pose';
import { Contador, EJERCICIOS, EstadoContador, IdEjercicio, ejercicioPorId } from '../../core/vision/ejercicios';
import { leerOpciones } from '../../core/vision/opciones-facial';
import { OpcionesEstacion, guardarOpcionesEstacion, leerOpcionesEstacion, OPCIONES_ESTACION } from '../../core/vision/opciones-estacion';
import { Serie, SocioEstacion } from '../../core/models/estacion';
import { mensajeDeError } from '../../core/utils/mensaje-error';

/** ¿Esta pestaña puede guardar? 'lista' = tiene su credencial; 'libre' = no guarda. */
type EstadoCredencial = 'pidiendo' | 'lista' | 'libre';

const SEGUNDOS_BUSCANDO_ROSTRO = 10;

/**
 * /estacion — la estación de ejercicio. Se abre en una pestaña aparte, como el
 * check-in. La cámara mira al socio de frente: MediaPipe Pose encuentra su
 * cuerpo, la estación cuenta sus repeticiones y el avatar de Unity lo imita
 * como un espejo.
 *
 * Si quien la abrió tenía la sesión del personal iniciada, la pestaña recibe
 * su credencial y el socio puede «entrar» con su rostro o su DNI: entonces
 * sus series se guardan. Si no, funciona igual pero no guarda nada.
 */
@Component({
  selector: 'app-estacion',
  imports: [FormsModule],
  templateUrl: './estacion.html',
  styleUrl: './estacion.css',
  host: { '(document:keydown)': 'alPresionar($event)' },
})
export class Estacion implements OnDestroy {
  private readonly auth = inject(Auth);
  private readonly credencial = inject(CredencialEstacion);
  private readonly api = inject(EstacionApi);
  private readonly facial = inject(MotorFacial);
  protected readonly poses = inject(MotorPose);
  protected readonly unity = inject(UnityPuente);

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');
  private readonly lienzoUnity = viewChild<ElementRef<HTMLCanvasElement>>('lienzoAvatar');

  protected readonly ejercicios = EJERCICIOS;
  protected readonly opciones = signal<OpcionesEstacion>(leerOpcionesEstacion());

  protected readonly estadoCredencial = signal<EstadoCredencial>('pidiendo');
  protected readonly socio = signal<SocioEstacion | null>(null);
  protected readonly identificando = signal<'no' | 'rostro' | 'dni'>('no');
  protected readonly mensajeEntrada = signal<string | null>(null);
  protected dni = '';

  protected readonly ejercicio = signal<IdEjercicio>('sentadilla');
  protected readonly datosEjercicio = computed(() => ejercicioPorId(this.ejercicio()));
  protected readonly cuenta = signal<EstadoContador>({ repeticiones: 0, correctas: 0, angulo: null, fase: 'inicio', aviso: null, falta: null });
  protected readonly series = signal<Serie[]>([]);
  protected readonly totalRepeticiones = computed(() => this.series().reduce((t, s) => t + s.repeticiones, 0) + this.cuenta().repeticiones);

  protected readonly camara = signal<'abriendo' | 'lista' | 'error'>('abriendo');
  protected readonly errorCamara = signal<string | null>(null);
  protected readonly cargandoModelo = computed(() => this.poses.estado() === 'cargando');
  protected readonly milisegundos = signal(0);
  protected readonly cuadrosPorSegundo = signal(0);
  protected readonly guardando = signal(false);
  protected readonly aviso = signal<{ texto: string; tipo: 'ok' | 'error' } | null>(null);
  protected readonly panel = signal(false);
  protected readonly avatarListo = computed(() => this.unity.estado() === 'listo');

  private contador = new Contador(ejercicioPorId('sentadilla'));
  private inicioSerie: number | null = null;
  private ultimaPersona = Date.now();
  private habiaPersona = false;
  private activo = true;
  private consultandoRostro = false;
  private finBusquedaRostro = 0;
  private cuadros: number[] = [];
  private audio: AudioContext | null = null;
  private avisoTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.prepararCredencial();
    afterNextRender(() => void this.arrancar());
    // Cuando la escena del avatar avisa «listo», se le dice si va en espejo.
    effect(() => {
      if (this.avatarListo()) untracked(() => this.unity.enviar('SetEspejo', String(this.opciones().espejo), 'EntrenadorController'));
    });
  }

  ngOnDestroy(): void {
    this.activo = false;
    this.facial.cerrarCamara();
    void this.unity.cerrar();
  }

  // ───────────────────────── arranque ─────────────────────────

  /** Igual que el check-in: si hay sesión del personal, pide la credencial de la estación. */
  private prepararCredencial(): void {
    if (this.credencial.obtener()) {
      this.estadoCredencial.set('lista');
      return;
    }
    if (!this.auth.estaAutenticado()) {
      this.estadoCredencial.set('libre');
      return;
    }
    this.credencial.solicitar().subscribe({
      next: () => this.estadoCredencial.set('lista'),
      error: () => this.estadoCredencial.set('libre'),
    });
  }

  private async arrancar(): Promise<void> {
    if (this.opciones().avatar) this.encenderAvatar();
    try {
      await this.facial.abrirCamara(this.video().nativeElement, this.opciones().camaraId);
      this.camara.set('lista');
    } catch (error) {
      this.camara.set('error');
      this.errorCamara.set(error instanceof Error ? error.message : String(error));
      return;
    }
    try {
      await this.poses.iniciar(this.opciones().gpu);
    } catch {
      return; // el mensaje queda en poses.error()
    }
    this.ciclo();
  }

  private encenderAvatar(): void {
    const lienzo = this.lienzoUnity()?.nativeElement;
    if (!lienzo) return;
    void this.unity.iniciar(lienzo, { modelo: 'Cubo', color: '#C6FF3D', autoRotar: false, escena: 'Entrenador' });
  }

  // ───────────────────────── cada cuadro ─────────────────────────

  private ciclo(): void {
    if (!this.activo) return;
    const siguiente = () => requestAnimationFrame(() => this.ciclo());
    const tarea = this.identificando() === 'rostro' ? this.buscarRostro() : this.analizarPose();
    void tarea.finally(siguiente);
  }

  private async analizarPose(): Promise<void> {
    const r = await this.poses.analizar(this.video().nativeElement);
    if (!r) return;
    const pose = r.pose ? corregirLados(r.pose) : null;

    const antes = this.contador.repeticiones;
    const estado = this.contador.procesar(pose);
    this.cuenta.set(estado);
    if (estado.repeticiones > antes) {
      this.inicioSerie ??= Date.now() - 2500; // la primera repetición ya llevaba un par de segundos
      this.pitido(estado.aviso ? 330 : 880);
    }

    const ej = this.datosEjercicio();
    dibujarEsqueleto(this.lienzo().nativeElement, r.ancho, r.alto, pose, estado.aviso ? '#ffc04d' : '#c6ff3d', ej.necesita);

    // El avatar: los 12 puntos que necesita, o volver al reposo si la persona se fue.
    if (pose) {
      this.unity.enviar('Pose', JSON.stringify({ p: puntosAvatar(pose) }), 'EntrenadorController');
      this.ultimaPersona = Date.now();
    } else if (this.habiaPersona) {
      this.unity.enviar('Reposo', '', 'EntrenadorController');
    }
    this.habiaPersona = !!pose;

    this.medir(r.milisegundos);
    this.revisarInactividad();
  }

  private medir(ms: number): void {
    const ahora = performance.now();
    this.cuadros = [...this.cuadros.filter((t) => ahora - t < 1000), ahora];
    this.cuadrosPorSegundo.set(this.cuadros.length);
    this.milisegundos.set(ms);
  }

  /** Nadie frente a la cámara por un rato: se guarda lo hecho y se cierra la sesión del socio. */
  private revisarInactividad(): void {
    if (!this.socio()) return;
    if (Date.now() - this.ultimaPersona > this.opciones().minutosInactivo * 60_000) {
      this.terminarSesion('Se cerró tu sesión porque no había nadie frente a la cámara.');
    }
  }

  // ───────────────────────── series ─────────────────────────

  protected elegir(id: IdEjercicio): void {
    if (id === this.ejercicio()) return;
    this.cerrarSerie();
    this.ejercicio.set(id);
    this.reiniciarContador();
  }

  /** Pasa la serie en curso a la lista (si tiene repeticiones) y empieza otra. */
  protected cerrarSerie(): void {
    const c = this.contador;
    if (c.repeticiones > 0) {
      const segundos = Math.max(1, Math.round((Date.now() - (this.inicioSerie ?? Date.now())) / 1000));
      this.series.update((s) => [...s, { ejercicio: this.ejercicio(), repeticiones: c.repeticiones, correctas: c.correctas, segundos }]);
    }
    this.reiniciarContador();
  }

  private reiniciarContador(): void {
    this.contador = new Contador(this.datosEjercicio());
    this.inicioSerie = null;
    this.cuenta.set(this.contador.procesar(null));
  }

  /** Terminar: guarda (si hay a quién) y deja la estación lista para el siguiente. */
  protected terminarSesion(motivo?: string): void {
    this.cerrarSerie();
    const socio = this.socio();
    const series = this.series();
    if (!socio || this.estadoCredencial() !== 'lista' || series.length === 0) {
      this.series.set([]);
      this.socio.set(null);
      if (motivo) this.mostrarAviso(motivo, 'ok');
      return;
    }
    this.guardando.set(true);
    this.api.guardarSesion(socio.id, series).subscribe({
      next: (r) => {
        this.guardando.set(false);
        this.series.set([]);
        this.socio.set(null);
        const texto = `Guardado: ${r.series} ${r.series === 1 ? 'serie' : 'series'} para ${socio.nombre}.`;
        this.mostrarAviso(motivo ? `${motivo} ${texto}` : texto, 'ok');
      },
      error: (error: HttpErrorResponse) => {
        this.guardando.set(false);
        this.mostrarAviso(mensajeDeError(error), 'error');
      },
    });
  }

  // ───────────────────────── entrar ─────────────────────────

  protected async entrarConRostro(): Promise<void> {
    this.desbloquearAudio();
    this.mensajeEntrada.set('Cargando el reconocimiento facial…');
    this.identificando.set('rostro');
    try {
      await this.facial.iniciar();
    } catch {
      this.identificando.set('no');
      this.mensajeEntrada.set('No se pudo cargar el reconocimiento facial. Escribe tu DNI.');
      return;
    }
    this.finBusquedaRostro = Date.now() + SEGUNDOS_BUSCANDO_ROSTRO * 1000;
    this.mensajeEntrada.set('Mira a la cámara…');
  }

  private async buscarRostro(): Promise<void> {
    if (this.facial.estado() !== 'listo' || this.consultandoRostro) return;
    if (Date.now() > this.finBusquedaRostro) {
      this.identificando.set('no');
      this.mensajeEntrada.set('No te reconocimos. Escribe tu DNI.');
      return;
    }
    const f = leerOpciones();
    const a = await this.facial.analizar(this.video().nativeElement, {
      fraccionMinima: f.fraccionMinima,
      frontalidadMinima: f.frontalidadMinima,
      conRecorte: false,
    });
    if (!a?.vector || this.identificando() !== 'rostro') return;
    this.consultandoRostro = true;
    this.api.identificar({ vector: a.vector }).subscribe({
      next: (r) => {
        this.consultandoRostro = false;
        if (this.identificando() === 'rostro') this.entro(r.socio);
      },
      error: () => (this.consultandoRostro = false), // 404: sigue mirando hasta que se acabe el tiempo
    });
  }

  protected entrarConDni(): void {
    const dni = this.dni.trim();
    if (!/^\d{8}$/.test(dni)) {
      this.mensajeEntrada.set('El DNI tiene 8 dígitos.');
      return;
    }
    this.desbloquearAudio();
    this.api.identificar({ dni }).subscribe({
      next: (r) => this.entro(r.socio),
      error: (error: HttpErrorResponse) => this.mensajeEntrada.set(mensajeDeError(error)),
    });
  }

  private entro(socio: SocioEstacion): void {
    // Lo que hizo antes de entrar también cuenta para él.
    this.socio.set(socio);
    this.identificando.set('no');
    this.mensajeEntrada.set(null);
    this.dni = '';
    this.ultimaPersona = Date.now();
    this.mostrarAviso(`Hola, ${socio.nombre}. Tus series se guardarán.`, 'ok');
  }

  protected cancelarEntrada(): void {
    this.identificando.set('no');
    this.mensajeEntrada.set(null);
  }

  // ───────────────────────── panel Ctrl+D ─────────────────────────

  protected alPresionar(evento: KeyboardEvent): void {
    if (evento.ctrlKey && evento.key.toLowerCase() === 'd') {
      evento.preventDefault();
      this.panel.update((v) => !v);
    }
  }

  protected guardarPanel(cambios: Partial<OpcionesEstacion>): void {
    const antes = this.opciones();
    const nuevas = { ...antes, ...cambios };
    this.opciones.set(nuevas);
    guardarOpcionesEstacion(nuevas);
    if (nuevas.espejo !== antes.espejo) this.unity.enviar('SetEspejo', String(nuevas.espejo), 'EntrenadorController');
    if (nuevas.gpu !== antes.gpu) {
      this.poses.apagar();
      void this.poses.iniciar(nuevas.gpu);
    }
  }

  protected restaurarPanel(): void {
    this.guardarPanel({ ...OPCIONES_ESTACION });
  }

  // ───────────────────────── detalles ─────────────────────────

  protected nombreEjercicio(id: IdEjercicio): string {
    return ejercicioPorId(id).nombre;
  }

  private mostrarAviso(texto: string, tipo: 'ok' | 'error'): void {
    clearTimeout(this.avisoTimer);
    this.aviso.set({ texto, tipo });
    this.avisoTimer = setTimeout(() => this.aviso.set(null), 5000);
  }

  /** Los navegadores no dejan sonar nada hasta que la persona toca la página. */
  protected desbloquearAudio(): void {
    this.audio ??= new AudioContext();
    if (this.audio.state === 'suspended') void this.audio.resume();
  }

  private pitido(hz: number): void {
    if (!this.audio) return;
    const o = this.audio.createOscillator();
    const g = this.audio.createGain();
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.15, this.audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.audio.currentTime + 0.15);
    o.connect(g).connect(this.audio.destination);
    o.start();
    o.stop(this.audio.currentTime + 0.16);
  }
}
