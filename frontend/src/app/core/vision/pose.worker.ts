/// <reference lib="webworker" />
import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { Punto, ResultadoPose } from './pose';

/*
 * Web Worker de la estación de ejercicio: aquí corre MediaPipe Pose, en un
 * hilo aparte, para que la pantalla (y el avatar de Unity) sigan fluidos.
 *
 * Mensajes que recibe:
 *   { tipo: 'iniciar', gpu }                  -> responde { tipo: 'listo' }
 *   { tipo: 'analizar', imagen, momento }     -> responde { tipo: 'pose', resultado }
 */

// MediaPipe llena la consola de mensajes internos («INFO: Created TensorFlow
// Lite XNNPACK delegate…», algunos como errores): se dejan pasar solo los de verdad.
for (const nivel of ['log', 'warn', 'error'] as const) {
  const original = console[nivel].bind(console);
  console[nivel] = (...partes: unknown[]) => {
    if (typeof partes[0] === 'string' && /^(INFO:|Graph successfully|[IW]\d{4} )/.test(partes[0])) return;
    original(...partes);
  };
}

let detector: PoseLandmarker | null = null;

const aPunto = (l: NormalizedLandmark): Punto => ({ x: l.x, y: l.y, z: l.z, visibilidad: l.visibility ?? 0 });

async function crear(gpu: boolean): Promise<PoseLandmarker> {
  // /mediapipe y /modelos los publica Angular (ver «assets» en angular.json).
  // true: la versión del motor que se carga como módulo, la que sirve en un
  // worker de módulo como los que crea Angular.
  const archivos = await FilesetResolver.forVisionTasks('/mediapipe', true);
  return PoseLandmarker.createFromOptions(archivos, {
    baseOptions: { modelAssetPath: '/modelos/pose_landmarker_full.task', delegate: gpu ? 'GPU' : 'CPU' },
    // Con GPU, MediaPipe dibuja en un canvas propio: en un worker tiene que ser un OffscreenCanvas.
    canvas: gpu ? new OffscreenCanvas(1, 1) : undefined,
    runningMode: 'VIDEO', // usa el cuadro anterior para seguir a la persona: más rápido y estable
    numPoses: 1,
  });
}

addEventListener('message', async ({ data }) => {
  try {
    if (data.tipo === 'iniciar') {
      try {
        detector = await crear(data.gpu);
      } catch (error) {
        if (!data.gpu) throw error;
        detector = await crear(false); // sin GPU disponible: CPU
      }
      postMessage({ tipo: 'listo' });
    } else if (data.tipo === 'analizar') {
      const imagen: ImageBitmap = data.imagen;
      const inicio = performance.now();
      const r = detector!.detectForVideo(imagen, data.momento);
      const resultado: ResultadoPose = {
        ancho: imagen.width,
        alto: imagen.height,
        pose: r.landmarks.length ? { imagen: r.landmarks[0].map(aPunto), mundo: r.worldLandmarks[0].map(aPunto) } : null,
        milisegundos: Math.round(performance.now() - inicio),
      };
      imagen.close();
      postMessage({ tipo: 'pose', resultado });
    }
  } catch (error) {
    postMessage({ tipo: 'error', mensaje: error instanceof Error ? error.message : String(error) });
  }
});
