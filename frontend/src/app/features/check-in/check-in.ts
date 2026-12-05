import {
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Auth } from '../../core/services/auth';
import { CredencialKiosco } from '../../core/services/credencial-kiosco';
import { Ingresos } from '../../core/services/ingresos';
import { ResultadoCheckIn } from '../../core/models/ingreso';
import { fechaCorta } from '../../core/utils/formato-fecha';
import { precioSoles } from '../../core/utils/formato-plan';
import { CamaraKiosco } from './camara-kiosco/camara-kiosco';
import { desbloquearSonido, sonarDenegado, sonarPermitido } from '../../core/utils/sonidos-checkin';

// Mismos tiempos que el sistema original (SegundosMostrarResultado y
// SegundosInactividadDni).
const SEGUNDOS_RESULTADO = 5;
const SEGUNDOS_INACTIVIDAD_DNI = 5;
const MENSAJE_REPOSO = 'Presiona Enter para registrar';

/** Lo que tiene la pantalla en cada momento. Define el color de fondo. */
type EstadoPantalla = 'reposo' | 'permitido' | 'duplicado' | 'denegado';

/** Si esta pestaña ya tiene su credencial de kiosco. */
type EstadoCredencial = 'lista' | 'pidiendo' | 'falta';

// La API de bloqueo de teclado (Chrome y Edge) todavía no está en los
// tipos de TypeScript: se declara lo justo para usarla.
type NavegadorConTeclado = Navigator & {
  keyboard?: { lock?: (teclas?: string[]) => Promise<void>; unlock?: () => void };
};

/**
 * /check-in — la pantalla de la puerta. Es la versión web de
 * CheckInWindow del sistema original: la lee el SOCIO, parado a dos o tres
 * metros y de paso, no recepción sentada frente al monitor. Por eso todo es
 * grande, el color del resultado baña la pantalla entera y vuelve sola al
 * reposo a los 5 segundos.
 *
 * Se abre en una pestaña propia desde el menú del sistema y trabaja con su
 * propia credencial de kiosco: no vence y solo sirve para registrar ingresos.
 */
@Component({
  selector: 'app-check-in',
  imports: [CamaraKiosco],
  templateUrl: './check-in.html',
  styleUrl: './check-in.css',
  host: {
    '(document:keydown)': 'alPresionarTecla($event)',
    '(document:fullscreenchange)': 'alCambiarPantallaCompleta()',
  },
})
export class CheckIn implements OnDestroy {
  private readonly api = inject(Ingresos);
  private readonly auth = inject(Auth);
  private readonly credencial = inject(CredencialKiosco);
  private readonly injector = inject(Injector);
  private readonly campoDni = viewChild<ElementRef<HTMLInputElement>>('campoDni');

  protected readonly dni = signal('');
  protected readonly resultado = signal<ResultadoCheckIn | null>(null);
  protected readonly mensaje = signal(MENSAJE_REPOSO);
  protected readonly mensajeEsError = signal(false);
  protected readonly procesando = signal(false);
  protected readonly pantallaCompleta = signal(false);
  protected readonly estadoCredencial = signal<EstadoCredencial>('pidiendo');

  // Tres colores para tres situaciones distintas. El duplicado NO se pinta
  // como permitido: si se viera igual, quien marcó dos veces creería que la
  // primera no funcionó.
  protected readonly estado = computed<EstadoPantalla>(() => {
    const r = this.resultado();
    if (!r) return 'reposo';
    if (r.resultado === 'permitido') return r.duplicado ? 'duplicado' : 'permitido';
    return 'denegado';
  });

  protected readonly veredicto = computed(() => {
    switch (this.estado()) {
      case 'permitido':
        return 'ADELANTE';
      case 'duplicado':
        return 'YA MARCASTE';
      default:
        return 'ACCESO DENEGADO';
    }
  });

  protected readonly fechaCorta = fechaCorta;
  protected readonly precioSoles = precioSoles;

  private timerResultado?: ReturnType<typeof setTimeout>;
  private timerInactividad?: ReturnType<typeof setTimeout>;
  private entroEnPantallaCompleta = false;

  constructor() {
    this.prepararCredencial();
  }

  /**
   * Al abrirse la pestaña:
   *  - si ya tiene credencial (por ejemplo, después de un F5), la usa;
   *  - si no, y hay alguien del personal con sesión, la pide con esa sesión;
   *  - si no hay sesión, no puede trabajar: hay que abrirla desde el sistema.
   */
  private prepararCredencial(): void {
    if (this.credencial.obtener()) {
      this.estadoCredencial.set('lista');
      this.enfocarDni();
      return;
    }

    if (!this.auth.estaAutenticado()) {
      this.faltaCredencial('Abre el check-in desde el menú del sistema, con una sesión del personal iniciada.');
      return;
    }

    this.credencial.solicitar().subscribe({
      next: () => {
        this.estadoCredencial.set('lista');
        this.enfocarDni();
      },
      error: (error: HttpErrorResponse) =>
        this.faltaCredencial(error.error?.mensaje ?? 'No se pudo obtener la credencial del kiosco.'),
    });
  }

  private faltaCredencial(mensaje: string): void {
    this.credencial.olvidar();
    this.estadoCredencial.set('falta');
    this.mensaje.set(mensaje);
    this.mensajeEsError.set(true);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timerResultado);
    clearTimeout(this.timerInactividad);
    if (this.pantallaCompleta()) {
      void this.salirDePantallaCompleta();
    }
  }

  // ------------------------------------------------------------ teclado
  /** Cada tecla escrita en el campo. */
  alEscribir(valor: string): void {
    this.dni.set(valor);

    // Un DNI tipeado a medias y abandonado se borra solo. Cada tecla
    // reinicia la cuenta, así que nunca corta a quien está escribiendo.
    clearTimeout(this.timerInactividad);
    if (valor) {
      this.timerInactividad = setTimeout(() => this.dni.set(''), SEGUNDOS_INACTIVIDAD_DNI * 1000);
    }
  }

  /** Escucha TODO el documento, no solo el campo. */
  alPresionarTecla(evento: KeyboardEvent): void {
    desbloquearSonido(); // la primera tecla habilita el audio (regla del navegador)

    // Ctrl+Alt+K entra y sale de pantalla completa (el "modo kiosco" del original).
    if (evento.ctrlKey && evento.altKey && evento.key.toLowerCase() === 'k') {
      evento.preventDefault();
      void this.alternarPantallaCompleta();
      return;
    }

    // Esc limpia la pantalla sin registrar nada.
    if (evento.key === 'Escape') {
      this.limpiar();
      return;
    }

    // Red de seguridad: si llega un dígito y el campo no tiene el foco, se
    // le devuelve ANTES de que el navegador decida dónde escribir el
    // carácter. Así no se pierde la primera cifra. En un kiosco nadie mira
    // si hay un cursor parpadeando.
    const campo = this.campoDni()?.nativeElement;
    const esDigito = /^[0-9]$/.test(evento.key);
    // Pero no si se está escribiendo en OTRO campo (el panel de la cámara).
    const enOtroCampo = document.activeElement instanceof HTMLInputElement && document.activeElement !== campo;
    if (esDigito && !evento.ctrlKey && !evento.altKey && campo && !enOtroCampo && document.activeElement !== campo) {
      campo.focus();
    }
  }

  // ------------------------------------------------------------ registrar
  registrar(): void {
    const dni = this.dni().trim();
    if (!dni || this.procesando() || this.estadoCredencial() !== 'lista') return;

    this.procesando.set(true);
    clearTimeout(this.timerInactividad);

    this.api.registrar(dni).subscribe({
      next: (r) => this.mostrar(r),
      error: (error: HttpErrorResponse) => this.mostrarError(error, dni),
    });
  }

  /** Muestra un resultado: del DNI o del reconocimiento facial (es el mismo). */
  protected mostrar(r: ResultadoCheckIn): void {
    this.procesando.set(false);
    this.dni.set(''); // la siguiente persona ya está esperando
    this.resultado.set(r);

    // Un duplicado suena como un permitido: el socio SÍ puede pasar.
    if (r.resultado === 'permitido') sonarPermitido();
    else sonarDenegado();

    clearTimeout(this.timerResultado);
    this.timerResultado = setTimeout(() => this.volverAlReposo(), SEGUNDOS_RESULTADO * 1000);
  }

  private mostrarError(error: HttpErrorResponse, dni: string): void {
    this.procesando.set(false);

    // 404: el DNI no es de nadie. Para la persona en la puerta es un
    // rechazo como cualquier otro, y se muestra igual.
    if (error.status === 404) {
      this.mostrar({
        id: null,
        resultado: 'denegado',
        duplicado: false,
        motivo: null,
        socioId: 0,
        socioDni: dni,
        socioNombre: '',
        planNombre: null,
        fechaFin: null,
        estadoMembresia: null,
        diasRestantes: null,
        saldoPendiente: null,
        mensaje: error.error?.mensaje ?? `No existe un socio con DNI ${dni}.`,
      });
      return;
    }

    // Lo demás NO es culpa del socio: no se le muestra «ACCESO DENEGADO».
    // Se avisa en el reposo, para que lo vea recepción.
    this.dni.set('');
    if (error.status === 401 || error.status === 403) {
      // La credencial dejó de valer (alguien cambió KIOSCO_SECRET para
      // revocar los kioscos). Hay que volver a abrirlo desde el sistema.
      this.faltaCredencial('La credencial de este kiosco ya no es válida. Vuelve a abrirlo desde el sistema.');
      return;
    }

    this.mensajeEsError.set(true);
    if (error.status === 0) {
      this.mensaje.set('Sin conexión con el servidor. Avisa en recepción.');
    } else {
      this.mensaje.set(error.error?.mensaje ?? 'No se pudo registrar el ingreso.');
    }
    this.enfocarDni();
  }

  limpiar(): void {
    clearTimeout(this.timerInactividad);
    this.dni.set('');
    this.volverAlReposo();
  }

  private volverAlReposo(): void {
    clearTimeout(this.timerResultado);
    this.resultado.set(null);
    this.mensaje.set(MENSAJE_REPOSO);
    this.mensajeEsError.set(false);
    this.enfocarDni();
  }

  /**
   * El campo vive dentro del bloque de reposo, que no existe mientras se
   * muestra el resultado. Hay que esperar a que Angular lo vuelva a dibujar
   * para poder enfocarlo: afterNextRender corre justo después de eso.
   */
  private enfocarDni(): void {
    afterNextRender(() => this.campoDni()?.nativeElement.focus(), { injector: this.injector });
  }

  // ------------------------------------------------------------ pantalla completa
  async alternarPantallaCompleta(): Promise<void> {
    if (this.pantallaCompleta()) {
      await this.salirDePantallaCompleta();
      return;
    }

    this.pantallaCompleta.set(true);

    // El navegador solo concede pantalla completa en respuesta a una acción
    // de la persona (una tecla, un clic). Ctrl+Alt+K y el botón lo son.
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      this.entroEnPantallaCompleta = true;
    } catch {
      // Si se niega, igual se ocultan las barras; F11 hace el resto.
    }

    // Chrome y Edge: con Escape "bloqueado", Esc llega a la página (limpia)
    // en vez de sacar de la pantalla completa. Para salir hay que MANTENER
    // Esc dos segundos. Otros navegadores no tienen esta API: se ignora.
    try {
      await (navigator as NavegadorConTeclado).keyboard?.lock?.(['Escape']);
    } catch {
      // permiso denegado: Esc saldrá de la pantalla completa al primer toque
    }

    this.enfocarDni();
  }

  private async salirDePantallaCompleta(): Promise<void> {
    (navigator as NavegadorConTeclado).keyboard?.unlock?.();
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
    }
    this.entroEnPantallaCompleta = false;
    this.pantallaCompleta.set(false);
    this.enfocarDni();
  }

  /** Si el navegador sacó la pantalla completa (Esc sostenido, F11), se sincroniza. */
  alCambiarPantallaCompleta(): void {
    if (!document.fullscreenElement && this.entroEnPantallaCompleta) {
      this.entroEnPantallaCompleta = false;
      this.pantallaCompleta.set(false);
      this.enfocarDni();
    }
  }
}
