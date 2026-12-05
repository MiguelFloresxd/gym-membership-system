import { Injectable, signal } from '@angular/core';
import type { Analisis, OpcionesAnalisis } from './facial';

/**
 * La cámara y el Web Worker que analiza sus imágenes. Lo usan el registro del
 * rostro (en la ficha) y el kiosco. Un solo worker para toda la aplicación:
 * cargar los modelos (37 MB) cuesta unos segundos y se hace una sola vez.
 */
@Injectable({ providedIn: 'root' })
export class MotorFacial {
  /** 'apagado' -> 'cargando' -> 'listo', o 'error' (con mensaje). */
  readonly estado = signal<'apagado' | 'cargando' | 'listo' | 'error'>('apagado');
  readonly error = signal<string | null>(null);

  private worker: Worker | null = null;
  private iniciando: Promise<void> | null = null;
  private pendiente: ((a: Analisis | null) => void) | null = null;
  private flujo: MediaStream | null = null;

  /** Crea el worker y carga los modelos (una sola vez). */
  iniciar(): Promise<void> {
    if (this.iniciando) return this.iniciando;
    this.estado.set('cargando');

    this.iniciando = new Promise<void>((resolver, rechazar) => {
      // new URL(..., import.meta.url): así Angular sabe que debe compilar
      // y publicar el archivo del worker.
      this.worker = new Worker(new URL('./facial.worker', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        if (data.tipo === 'listo') {
          this.estado.set('listo');
          resolver();
        } else if (data.tipo === 'analisis') {
          this.pendiente?.(data.analisis);
          this.pendiente = null;
        } else if (data.tipo === 'error') {
          this.error.set(data.mensaje);
          if (this.estado() === 'cargando') {
            this.estado.set('error');
            this.iniciando = null;
            rechazar(new Error(data.mensaje));
          }
          this.pendiente?.(null);
          this.pendiente = null;
        }
      };
      this.worker.postMessage({ tipo: 'iniciar' });
    });
    return this.iniciando;
  }

  /**
   * Enciende la cámara y la muestra en el <video>. El navegador pide permiso
   * la primera vez, y solo lo concede en una página segura (HTTPS o localhost).
   */
  async abrirCamara(video: HTMLVideoElement, camaraId = ''): Promise<void> {
    this.cerrarCamara();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('El navegador solo abre la cámara en una página segura: entra por https:// o por localhost.');
    }
    try {
      this.flujo = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: 640, height: 480, ...(camaraId ? { deviceId: { exact: camaraId } } : {}) },
      });
    } catch (error) {
      throw new Error(motivoCamara(error));
    }
    video.srcObject = this.flujo;
    video.muted = true;
    await video.play();
  }

  cerrarCamara(): void {
    this.flujo?.getTracks().forEach((pista) => pista.stop());
    this.flujo = null;
  }

  /** Las cámaras conectadas, para elegir una en el panel del kiosco. */
  async camaras(): Promise<MediaDeviceInfo[]> {
    const dispositivos = await navigator.mediaDevices.enumerateDevices();
    return dispositivos.filter((d) => d.kind === 'videoinput');
  }

  /** ¿Hay un análisis en curso? Mientras tanto no se manda otro. */
  ocupado(): boolean {
    return this.pendiente !== null;
  }

  /**
   * Analiza el cuadro actual del video. Devuelve null si el worker sigue con
   * el anterior (no se acumulan pedidos) o si falló.
   */
  async analizar(video: HTMLVideoElement, opciones: OpcionesAnalisis): Promise<Analisis | null> {
    if (!this.worker || this.estado() !== 'listo' || this.pendiente || video.readyState < 2) return null;
    // ImageBitmap: una copia del cuadro que se TRANSFIERE al worker sin copiar otra vez.
    const imagen = await createImageBitmap(video);
    return new Promise((resolver) => {
      this.pendiente = resolver;
      this.worker!.postMessage({ tipo: 'analizar', imagen, opciones }, [imagen]);
    });
  }
}

/** Los errores de getUserMedia vienen en inglés y con nombres técnicos. */
function motivoCamara(error: unknown): string {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No se encontró la cámara. Revisa que esté conectada (o elige otra con Ctrl+D en el kiosco).';
    case 'NotAllowedError':
      return 'El navegador no tiene permiso para usar la cámara. Permítelo en el candado de la barra de direcciones.';
    case 'NotReadableError':
      return 'La cámara está ocupada por otro programa. Ciérralo (por ejemplo, el kiosco del sistema anterior) y vuelve a intentar.';
    default:
      return error instanceof Error ? error.message : 'No se pudo abrir la cámara.';
  }
}
