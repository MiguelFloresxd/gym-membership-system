import { Injectable, signal } from '@angular/core';
import type { ResultadoPose } from './pose';

/**
 * El Web Worker que encuentra el cuerpo con MediaPipe Pose. No abre la cámara:
 * analiza el <video> que le pasen (la cámara la abre MotorFacial, que la
 * estación también usa para reconocer el rostro).
 */
@Injectable({ providedIn: 'root' })
export class MotorPose {
  readonly estado = signal<'apagado' | 'cargando' | 'listo' | 'error'>('apagado');
  readonly error = signal<string | null>(null);

  private worker: Worker | null = null;
  private iniciando: Promise<void> | null = null;
  private pendiente: ((r: ResultadoPose | null) => void) | null = null;
  private ultimoMomento = 0;

  /** Crea el worker y carga el modelo (una sola vez). */
  iniciar(gpu = false): Promise<void> {
    if (this.iniciando) return this.iniciando;
    this.estado.set('cargando');
    this.iniciando = new Promise<void>((resolver, rechazar) => {
      this.worker = new Worker(new URL('./pose.worker', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        if (data.tipo === 'listo') {
          this.estado.set('listo');
          resolver();
        } else if (data.tipo === 'pose') {
          this.pendiente?.(data.resultado);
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
      this.worker.postMessage({ tipo: 'iniciar', gpu });
    });
    return this.iniciando;
  }

  /** Cierra el worker (al cambiar entre CPU y GPU hay que crearlo de nuevo). */
  apagar(): void {
    this.worker?.terminate();
    this.worker = null;
    this.iniciando = null;
    this.pendiente?.(null);
    this.pendiente = null;
    this.estado.set('apagado');
  }

  /** Analiza el cuadro actual. null si sigue con el anterior o si falló. */
  async analizar(video: HTMLVideoElement): Promise<ResultadoPose | null> {
    if (!this.worker || this.estado() !== 'listo' || this.pendiente || video.readyState < 2) return null;
    const imagen = await createImageBitmap(video);
    // En modo VIDEO cada cuadro necesita un momento (ms) mayor que el anterior.
    const momento = Math.max(Math.round(performance.now()), this.ultimoMomento + 1);
    this.ultimoMomento = momento;
    return new Promise((resolver) => {
      this.pendiente = resolver;
      this.worker!.postMessage({ tipo: 'analizar', imagen, momento }, [imagen]);
    });
  }
}
