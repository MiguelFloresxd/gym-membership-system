/**
 * Visión por computadora del rostro: YuNet (detecta caras) + SFace (las
 * describe con 128 números). Es la misma cuenta que DnnFacial.cs del sistema
 * original, que a su vez la tomó de OpenCV. Aquí solo hay funciones puras
 * (números entran, números salen); los modelos corren en facial.worker.ts.
 *
 * Probado contra OpenCV: las mismas cajas y puntos, y el mismo vector
 * (coseno 1,00000). Por eso un rostro registrado aquí sirve en el sistema
 * de escritorio y al revés.
 */

/** Una cara: caja (x, y, ancho, alto), 5 puntos (ojos, nariz, comisuras) y puntaje. */
export interface Cara {
  x: number;
  y: number;
  ancho: number;
  alto: number;
  puntos: [number, number][]; // ojo der., ojo izq., nariz, boca der., boca izq.
  puntaje: number;
}

/** Por qué una cara no sirve como muestra (para decirle al socio qué corregir). */
export type MotivoFacial = 'ok' | 'sin-rostro' | 'fuera-de-cuadro' | 'muy-lejos' | 'de-perfil';

/** Lo que el registro y el kiosco le piden al análisis de un cuadro. */
export interface OpcionesAnalisis {
  fraccionMinima: number;
  frontalidadMinima: number;
  conRecorte: boolean; // solo el registro necesita la foto
}

export interface Analisis {
  ancho: number;
  alto: number;
  caras: Cara[];
  principal: number; // índice de la cara evaluada (la más grande), -1 si no hay
  motivo: MotivoFacial;
  anchoRelativo: number; // ancho de la cara principal / ancho de la imagen
  vector: number[] | null; // 128 números, solo si motivo === 'ok'
  recorte: string | null; // "data:image/jpeg;base64,..." si se pidió
  milisegundos: number;
}

const PASOS = [8, 16, 32]; // YuNet mira la imagen a tres escalas

/** Ancho y alto redondeados al múltiplo de 32 que exige YuNet. */
export function tamanoYunet(ancho: number, alto: number): [number, number] {
  return [Math.ceil(ancho / 32) * 32, Math.ceil(alto / 32) * 32];
}

/**
 * La imagen (RGBA del canvas) como la espera YuNet: canales B, G, R por
 * separado, valores 0..255, con relleno negro hasta el múltiplo de 32.
 */
export function entradaYunet(rgba: Uint8ClampedArray, ancho: number, alto: number): Float32Array {
  const [pw, ph] = tamanoYunet(ancho, alto);
  const plano = pw * ph;
  const datos = new Float32Array(3 * plano);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = (y * ancho + x) * 4;
      const j = y * pw + x;
      datos[j] = rgba[i + 2]; // B
      datos[plano + j] = rgba[i + 1]; // G
      datos[2 * plano + j] = rgba[i]; // R
    }
  }
  return datos;
}

type Salidas = Record<string, Float32Array>;

/** Convierte las 12 salidas de YuNet en caras (el PostProcesar de DnnFacial.cs). */
export function leerCaras(salidas: Salidas, pw: number, ph: number, umbral = 0.8, nms = 0.3, maximo = 10): Cara[] {
  const caras: Cara[] = [];
  for (const paso of PASOS) {
    const columnas = pw / paso;
    const filas = ph / paso;
    const cls = salidas[`cls_${paso}`], obj = salidas[`obj_${paso}`];
    const caja = salidas[`bbox_${paso}`], kps = salidas[`kps_${paso}`];
    for (let r = 0; r < filas; r++) {
      for (let c = 0; c < columnas; c++) {
        const i = r * columnas + c;
        const puntaje = Math.sqrt(limitar(cls[i]) * limitar(obj[i]));
        if (puntaje < umbral) continue;
        const cx = (c + caja[i * 4]) * paso, cy = (r + caja[i * 4 + 1]) * paso;
        const ancho = Math.exp(caja[i * 4 + 2]) * paso, alto = Math.exp(caja[i * 4 + 3]) * paso;
        const puntos: [number, number][] = [];
        for (let n = 0; n < 5; n++) puntos.push([(kps[i * 10 + 2 * n] + c) * paso, (kps[i * 10 + 2 * n + 1] + r) * paso]);
        caras.push({ x: cx - ancho / 2, y: cy - alto / 2, ancho, alto, puntos, puntaje });
      }
    }
  }
  // NMS: de varias cajas sobre la misma cara queda la de mejor puntaje.
  caras.sort((a, b) => b.puntaje - a.puntaje);
  const quedan: Cara[] = [];
  for (const cara of caras) {
    if (quedan.every((otra) => solape(cara, otra) <= nms)) quedan.push(cara);
    if (quedan.length === maximo) break;
  }
  return quedan;
}

const limitar = (v: number) => Math.min(Math.max(v, 0), 1);

function solape(a: Cara, b: Cara): number {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.ancho, b.x + b.ancho), y2 = Math.min(a.y + a.alto, b.y + b.alto);
  const comun = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return comun / (a.ancho * a.alto + b.ancho * b.alto - comun);
}

/**
 * Controles de calidad (EvaluarCalidad del original): la cara entera dentro
 * del cuadro, suficientemente cerca y de frente. Sin esto, media cara en el
 * borde o alguien pasando de lejos contarían como muestra válida.
 */
export function evaluarCalidad(cara: Cara, ancho: number, alto: number, fraccionMinima: number, frontalidadMinima: number): MotivoFacial {
  if (cara.x < 0 || cara.y < 0 || cara.x + cara.ancho > ancho || cara.y + cara.alto > alto) return 'fuera-de-cuadro';
  if (cara.ancho < ancho * fraccionMinima) return 'muy-lejos';
  const [ojoDer, ojoIzq, nariz] = cara.puntos;
  const aDer = Math.abs(nariz[0] - ojoDer[0]), aIzq = Math.abs(nariz[0] - ojoIzq[0]);
  const mayor = Math.max(aDer, aIzq), menor = Math.min(aDer, aIzq);
  // De frente, la nariz queda a la misma distancia de los dos ojos.
  if (mayor > 0 && menor / mayor < frontalidadMinima) return 'de-perfil';
  return 'ok';
}

// Dónde deben quedar los 5 puntos en el recorte de 112x112 que espera SFace.
const DESTINO: [number, number][] = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];
const MEDIA_DESTINO: [number, number] = [56.0262, 71.9008];

/**
 * Matriz de similitud (giro + escala + traslado) que lleva los 5 puntos de la
 * cara a su lugar en el recorte: el método de Umeyama de DnnFacial.cs. La
 * descomposición SVD de 2x2 se resuelve con fórmulas cerradas.
 * Devuelve [a, b, c, d, e, f]:  x' = a·x + b·y + c ;  y' = d·x + e·y + f
 */
export function matrizSimilitud(cara: Cara): number[] {
  const src = cara.puntos;
  const mx = src.reduce((s, p) => s + p[0], 0) / 5, my = src.reduce((s, p) => s + p[1], 0) / 5;
  const sc = src.map((p) => [p[0] - mx, p[1] - my]);
  const dc = DESTINO.map((p) => [p[0] - MEDIA_DESTINO[0], p[1] - MEDIA_DESTINO[1]]);

  let a00 = 0, a01 = 0, a10 = 0, a11 = 0;
  for (let i = 0; i < 5; i++) {
    a00 += dc[i][0] * sc[i][0]; a01 += dc[i][0] * sc[i][1];
    a10 += dc[i][1] * sc[i][0]; a11 += dc[i][1] * sc[i][1];
  }
  a00 /= 5; a01 /= 5; a10 /= 5; a11 /= 5;

  const signo = a00 * a11 - a01 * a10 < 0 ? -1 : 1;
  // SVD de 2x2: A = Giro(phi) · diag(s0, s1) · Giro(theta)
  const E = (a00 + a11) / 2, F = (a00 - a11) / 2, G = (a10 + a01) / 2, H = (a10 - a01) / 2;
  const Q = Math.hypot(E, H), R = Math.hypot(F, G);
  const s0 = Q + R, s1 = Math.abs(Q - R);
  const a1 = Math.atan2(G, F), a2 = Math.atan2(H, E);
  const theta = (a2 - a1) / 2, phi = (a2 + a1) / 2;
  const d = signo * (Q - R >= 0 ? 1 : -1);
  const c1 = Math.cos(phi), n1 = Math.sin(phi), c2 = Math.cos(theta), n2 = Math.sin(theta);
  const t00 = c1 * c2 - n1 * d * n2, t01 = -c1 * n2 - n1 * d * c2;
  const t10 = n1 * c2 + c1 * d * n2, t11 = -n1 * n2 + c1 * d * c2;

  let v1 = 0, v2 = 0;
  for (const p of sc) { v1 += p[0] ** 2; v2 += p[1] ** 2; }
  const escala = (s0 + s1 * signo) / ((v1 + v2) / 5);
  const ts0 = t00 * mx + t01 * my, ts1 = t10 * mx + t11 * my;
  return [t00 * escala, t01 * escala, MEDIA_DESTINO[0] - escala * ts0, t10 * escala, t11 * escala, MEDIA_DESTINO[1] - escala * ts1];
}

/**
 * Recorte alineado de 112x112 (RGBA), con interpolación bilineal: el
 * WarpAffine de OpenCV. Para cada píxel del recorte se busca de dónde viene
 * en la imagen original (la matriz inversa) y se mezclan sus 4 vecinos.
 */
export function alinear(rgba: Uint8ClampedArray, ancho: number, alto: number, m: number[]): Uint8ClampedArray {
  const [a, b, c, d, e, f] = m;
  const det = a * e - b * d;
  const ia = e / det, ib = -b / det, id = -d / det, ie = a / det;
  const ic = -(ia * c + ib * f), iff = -(id * c + ie * f);
  const salida = new Uint8ClampedArray(112 * 112 * 4);
  const px = (x: number, y: number, canal: number) =>
    x >= 0 && y >= 0 && x < ancho && y < alto ? rgba[(y * ancho + x) * 4 + canal] : 0;
  for (let y = 0; y < 112; y++) {
    for (let x = 0; x < 112; x++) {
      const sx = ia * x + ib * y + ic, sy = id * x + ie * y + iff;
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      const k = (y * 112 + x) * 4;
      for (let canal = 0; canal < 3; canal++) {
        salida[k + canal] = Math.round(
          px(x0, y0, canal) * (1 - fx) * (1 - fy) + px(x0 + 1, y0, canal) * fx * (1 - fy) +
          px(x0, y0 + 1, canal) * (1 - fx) * fy + px(x0 + 1, y0 + 1, canal) * fx * fy
        );
      }
      salida[k + 3] = 255;
    }
  }
  return salida;
}

/** El recorte como lo espera SFace: canales R, G, B por separado, 0..255. */
export function entradaSface(recorte: Uint8ClampedArray): Float32Array {
  const plano = 112 * 112;
  const datos = new Float32Array(3 * plano);
  for (let i = 0; i < plano; i++) {
    datos[i] = recorte[i * 4]; // R
    datos[plano + i] = recorte[i * 4 + 1]; // G
    datos[2 * plano + i] = recorte[i * 4 + 2]; // B
  }
  return datos;
}

/** Largo 1: así el parecido entre dos vectores es la suma de sus productos. */
export function normalizar(vector: ArrayLike<number>): number[] {
  const largo = Math.sqrt(Array.from(vector).reduce((s, x) => s + x * x, 0));
  return Array.from(vector, (x) => x / largo);
}

/** Parecido entre dos vectores normalizados: 1 = la misma cara. */
export function coseno(a: number[], b: number[]): number {
  return a.reduce((s, x, i) => s + x * b[i], 0);
}
