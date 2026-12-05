import { Injectable, signal } from '@angular/core';

// Unity deja su build Web en public/unity/visor3d/ y nombra los archivos como
// la carpeta de salida: visor3d.loader.js, visor3d.data, visor3d.wasm...
const RUTA_BUILD = 'unity/visor3d/Build';
const NOMBRE_BUILD = 'visor3d';

// GameObject de la escena de Unity que recibe los mensajes.
const OBJETO_UNITY = 'VisorController';

/** Lo que Unity lee al arrancar (clase ConfigVisor en AndroidPuente.cs). */
export interface ConfigVisor {
  modelo: string;
  color: string;
  autoRotar: boolean;
  /** '' = el visor de modelos; 'Entrenador' = el avatar de la estación de ejercicio. */
  escena?: string;
}

export type EstadoVisor = 'inactivo' | 'cargando' | 'listo' | 'error';

/** La parte de la instancia de Unity que usamos. */
interface InstanciaUnity {
  SendMessage(objeto: string, metodo: string, valor?: string): void;
  Quit(): Promise<void>;
}

// El cargador de Unity (visor3d.loader.js) crea esta función global.
declare global {
  interface Window {
    createUnityInstance?: (
      canvas: HTMLCanvasElement,
      config: Record<string, string>,
      alProgresar?: (progreso: number) => void,
    ) => Promise<InstanciaUnity>;
    visorConfig?: string;
  }
}

/**
 * Puente entre Angular y Unity:
 *  - Angular -> Unity: enviar() usa SendMessage(objeto, método, parámetro).
 *  - Unity -> Angular: PuenteWeb.jslib dispara el evento 'unity-mensaje' en window
 *    y este servicio lo traduce a signals que los componentes muestran.
 */
@Injectable({
  providedIn: 'root',
})
export class UnityPuente {
  private instancia: InstanciaUnity | null = null;

  // Cada carga recibe un número. Si el usuario sale de la página mientras Unity
  // todavía está cargando, el número cambia y esa carga se descarta al terminar.
  private intento = 0;

  readonly estado = signal<EstadoVisor>('inactivo');
  readonly progreso = signal(0);
  readonly modelo = signal('');
  readonly autoRotar = signal(true);
  readonly toques = signal(0);
  readonly ultimaPiezaTocada = signal<string | null>(null);
  readonly detalleError = signal<string | null>(null);

  // Función flecha: así 'this' sigue siendo el servicio cuando la llama window.
  private readonly alRecibirMensaje = (evento: Event): void => {
    const { tipo, valor } = (evento as CustomEvent<{ tipo: string; valor: string }>).detail;
    this.procesarMensaje(tipo, valor);
  };

  async iniciar(canvas: HTMLCanvasElement, config: ConfigVisor): Promise<void> {
    await this.cerrar();
    const miIntento = ++this.intento;

    this.estado.set('cargando');
    this.progreso.set(0);
    this.toques.set(0);
    this.ultimaPiezaTocada.set(null);
    this.detalleError.set(null);

    // La configuración queda lista ANTES de crear Unity, porque Unity
    // la pide en su Start() (ObtenerConfigInicialWeb en el .jslib).
    window.visorConfig = JSON.stringify(config);
    window.addEventListener('unity-mensaje', this.alRecibirMensaje);

    // Unity busca el canvas con "#" + id para escuchar el teclado. Sin id, falla al
    // arrancar con "'#' is not a valid selector".
    if (!canvas.id) {
      canvas.id = 'unity-canvas';
    }

    try {
      await cargarScript(`${RUTA_BUILD}/${NOMBRE_BUILD}.loader.js`);
      const crearInstancia = window.createUnityInstance;
      if (!crearInstancia) {
        // El servidor respondió, pero no con el cargador de Unity (suele devolver
        // el index.html de Angular cuando no encuentra el archivo).
        throw new Error(
          `El servidor no entregó ${NOMBRE_BUILD}.loader.js. Si copiaste la carpeta Build ` +
            'con ng serve abierto, deténlo (Ctrl + C) y vuelve a iniciarlo.',
        );
      }

      const instancia = await crearInstancia(
        canvas,
        {
          dataUrl: `${RUTA_BUILD}/${NOMBRE_BUILD}.data`,
          frameworkUrl: `${RUTA_BUILD}/${NOMBRE_BUILD}.framework.js`,
          codeUrl: `${RUTA_BUILD}/${NOMBRE_BUILD}.wasm`,
          companyName: 'UNAM',
          productName: 'Visor3D',
          productVersion: '1.0',
        },
        (progreso) => this.progreso.set(progreso),
      );

      if (miIntento !== this.intento) {
        await instancia.Quit(); // el usuario ya salió de la página
        return;
      }
      this.instancia = instancia;
    } catch (error) {
      if (miIntento === this.intento) {
        console.error('[Visor3D] No se pudo cargar Unity:', error);
        this.detalleError.set(error instanceof Error ? error.message : String(error));
        this.estado.set('error');
      }
    }
  }

  /**
   * Angular → Unity: método público y un parámetro de texto. Por defecto va al
   * VisorController; la estación de ejercicio le habla a «EntrenadorController».
   */
  enviar(metodo: string, valor = '', objeto = OBJETO_UNITY): void {
    if (this.estado() !== 'listo') return; // antes de «listo» la escena todavía no existe
    this.instancia?.SendMessage(objeto, metodo, valor);
  }

  /** Cierra Unity y libera su memoria. Solo puede existir una instancia a la vez. */
  async cerrar(): Promise<void> {
    this.intento++;
    window.removeEventListener('unity-mensaje', this.alRecibirMensaje);
    const instancia = this.instancia;
    this.instancia = null;
    this.estado.set('inactivo');
    if (instancia) {
      await instancia.Quit();
    }
  }

  /** Unity -> Angular: cada evento actualiza una signal. */
  private procesarMensaje(tipo: string, valor: string): void {
    switch (tipo) {
      case 'listo':
        this.estado.set('listo');
        this.modelo.set(valor);
        break;
      case 'modelo':
        this.modelo.set(valor);
        break;
      case 'toque':
        this.toques.update((n) => n + 1);
        this.ultimaPiezaTocada.set(valor);
        break;
      case 'autoRotar':
        this.autoRotar.set(valor === 'true');
        break;
    }
  }
}

/** Agrega un <script> a la página una sola vez y espera a que cargue. */
function cargarScript(src: string): Promise<void> {
  if (window.createUnityInstance) {
    return Promise.resolve(); // ya se cargó en una visita anterior
  }
  return new Promise((resolver, rechazar) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolver();
    script.onerror = () => rechazar(new Error(`No se encontró ${src}`));
    document.body.appendChild(script);
  });
}
