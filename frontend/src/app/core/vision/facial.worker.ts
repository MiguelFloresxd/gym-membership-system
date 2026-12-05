/// <reference lib="webworker" />
/**
 * Corre los dos modelos fuera de la pantalla. Detectar y describir una cara
 * tarda ~100 ms: en el hilo principal, la página se trabaría cada vez. En un
 * Web Worker trabaja aparte y la pantalla sigue fluida.
 *
 * Mensajes que recibe:
 *   { tipo: 'iniciar' }                         -> carga los modelos
 *   { tipo: 'analizar', imagen, opciones }      -> responde con el análisis
 */
import * as ort from 'onnxruntime-web/wasm';
import {
  Analisis, OpcionesAnalisis, alinear, entradaSface, entradaYunet, evaluarCalidad, leerCaras, matrizSimilitud, normalizar, tamanoYunet,
} from './facial';

// Los archivos .wasm de ONNX Runtime se sirven desde /ort (ver angular.json).
ort.env.wasm.wasmPaths = '/ort/';
ort.env.wasm.numThreads = 1;
// Solo errores: los modelos de OpenCV traen avisos de optimización que no afectan el resultado.
ort.env.logLevel = 'error';
const sesion: ort.InferenceSession.SessionOptions = { logSeverityLevel: 3 };

let detector: ort.InferenceSession | null = null;
let reconocedor: ort.InferenceSession | null = null;

addEventListener('message', async ({ data }) => {
  try {
    if (data.tipo === 'iniciar') {
      await iniciar();
      postMessage({ tipo: 'listo' });
    } else if (data.tipo === 'analizar') {
      const analisis = await analizar(data.imagen as ImageBitmap, data.opciones as OpcionesAnalisis);
      postMessage({ tipo: 'analisis', analisis });
    }
  } catch (error) {
    postMessage({ tipo: 'error', mensaje: error instanceof Error ? error.message : String(error) });
  }
});

async function iniciar(): Promise<void> {
  if (detector && reconocedor) return;
  detector = await ort.InferenceSession.create('/modelos/face_detection_yunet_2023mar_dinamico.onnx', sesion);
  reconocedor = await ort.InferenceSession.create('/modelos/face_recognition_sface_2021dec.onnx', sesion);
}

async function analizar(imagen: ImageBitmap, opciones: OpcionesAnalisis): Promise<Analisis> {
  const inicio = performance.now();
  if (!detector || !reconocedor) await iniciar();

  // Los píxeles del cuadro de la cámara.
  const { width: ancho, height: alto } = imagen;
  const lienzo = new OffscreenCanvas(ancho, alto);
  const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(imagen, 0, 0);
  imagen.close();
  const rgba = ctx.getImageData(0, 0, ancho, alto).data;

  // 1. Detectar caras.
  const [pw, ph] = tamanoYunet(ancho, alto);
  const entrada = new ort.Tensor('float32', entradaYunet(rgba, ancho, alto), [1, 3, ph, pw]);
  const salida = await detector!.run({ [detector!.inputNames[0]]: entrada });
  const datos: Record<string, Float32Array> = {};
  for (const [nombre, tensor] of Object.entries(salida)) datos[nombre] = tensor.data as Float32Array;
  const caras = leerCaras(datos, pw, ph);

  const base = { ancho, alto, caras, vector: null, recorte: null };
  if (caras.length === 0) {
    return { ...base, principal: -1, motivo: 'sin-rostro', anchoRelativo: 0, milisegundos: performance.now() - inicio };
  }

  // 2. Se evalúa la cara más grande: en un kiosco, quien marca es quien está más cerca.
  let principal = 0;
  caras.forEach((c, i) => { if (c.ancho * c.alto > caras[principal].ancho * caras[principal].alto) principal = i; });
  const cara = caras[principal];
  const anchoRelativo = cara.ancho / ancho;
  const motivo = evaluarCalidad(cara, ancho, alto, opciones.fraccionMinima, opciones.frontalidadMinima);
  if (motivo !== 'ok') {
    return { ...base, principal, motivo, anchoRelativo, milisegundos: performance.now() - inicio };
  }

  // 3. Alinear a 112x112 y describir con 128 números.
  const recorte = alinear(rgba, ancho, alto, matrizSimilitud(cara));
  const vectorSalida = await reconocedor!.run({
    [reconocedor!.inputNames[0]]: new ort.Tensor('float32', entradaSface(recorte), [1, 3, 112, 112]),
  });
  const vector = normalizar(Object.values(vectorSalida)[0].data as Float32Array);

  let foto: string | null = null;
  if (opciones.conRecorte) foto = await aJpeg(recorte);

  return { ...base, principal, motivo, anchoRelativo, vector, recorte: foto, milisegundos: performance.now() - inicio };
}

/** El recorte de 112x112 como JPEG en base64: será la foto de la ficha. */
async function aJpeg(recorte: Uint8ClampedArray): Promise<string> {
  const lienzo = new OffscreenCanvas(112, 112);
  lienzo.getContext('2d')!.putImageData(new ImageData(recorte, 112, 112), 0, 0);
  const blob = await lienzo.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let texto = '';
  for (const b of bytes) texto += String.fromCharCode(b);
  return `data:image/jpeg;base64,${btoa(texto)}`;
}
