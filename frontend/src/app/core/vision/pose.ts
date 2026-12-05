/**
 * Lo que devuelve MediaPipe Pose y las cuentas que se hacen con eso.
 * Funciones puras: entran puntos, salen números. No saben nada de Angular
 * ni de la cámara, igual que facial.ts.
 */

/** Un punto del cuerpo. En la imagen: x, y de 0 a 1. En el mundo: metros. */
export interface Punto {
  x: number;
  y: number;
  z: number;
  visibilidad: number; // 0 a 1: qué tan seguro está de que ese punto se ve
}

/**
 * Lo que MediaPipe ve en un cuadro.
 *  - imagen: los 33 puntos sobre la imagen, para dibujar el esqueleto.
 *  - mundo:  los mismos 33 en 3D, en metros, con el centro de la cadera como
 *            origen; x hacia la derecha de la imagen, y hacia ABAJO y z más
 *            chico = más cerca de la cámara. Con estos se miden los ángulos.
 */
export interface Pose {
  imagen: Punto[];
  mundo: Punto[];
}

export interface ResultadoPose {
  ancho: number;
  alto: number;
  pose: Pose | null; // null: no hay nadie frente a la cámara
  milisegundos: number;
}

/** Los puntos que usa la estación (numeración de MediaPipe, 33 en total). */
export const P = {
  nariz: 0,
  hombroIzq: 11, hombroDer: 12,
  codoIzq: 13, codoDer: 14,
  munecaIzq: 15, munecaDer: 16,
  caderaIzq: 23, caderaDer: 24,
  rodillaIzq: 25, rodillaDer: 26,
  tobilloIzq: 27, tobilloDer: 28,
} as const;

/** Huesos que se dibujan: pares de puntos. */
export const HUESOS: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
];

// Pares izquierda/derecha.
const PARES: [number, number][] = [
  [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22],
  [23, 24], [25, 26], [27, 28], [29, 30], [31, 32], [1, 4], [2, 5], [3, 6], [7, 8], [9, 10],
];

/** Ángulo en el punto b, entre a y c, en grados (0 a 180). Con x, y, z. */
export function angulo(a: Punto, b: Punto, c: Punto): number {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z];
  const v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const punto = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const largo = Math.hypot(u[0], u[1], u[2]) * Math.hypot(v[0], v[1], v[2]);
  if (largo === 0) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, punto / largo))) * 180) / Math.PI;
}

/** Ángulo (grados) entre un segmento a→b y la vertical hacia abajo. */
export function anguloConVertical(a: Punto, b: Punto): number {
  return angulo({ x: a.x, y: a.y + 1, z: a.z, visibilidad: 1 }, a, b);
}

/**
 * A veces MediaPipe cree que la persona está de espaldas y cambia izquierda
 * por derecha. En la estación la persona SIEMPRE mira a la cámara, así que
 * su hombro izquierdo tiene que quedar a la derecha de la imagen (x mayor).
 * Si no, se intercambian los lados.
 */
export function corregirLados(pose: Pose): Pose {
  const m = pose.mundo;
  if (m[P.hombroIzq].x >= m[P.hombroDer].x) return pose;
  const cambiar = (puntos: Punto[]) => {
    const copia = puntos.slice();
    for (const [a, b] of PARES) [copia[a], copia[b]] = [copia[b], copia[a]];
    return copia;
  };
  return { imagen: cambiar(pose.imagen), mundo: cambiar(pose.mundo) };
}

/** ¿Se ven bien todos estos puntos? */
export function seVen(pose: Pose, puntos: readonly number[], minimo = 0.5): boolean {
  return puntos.every((i) => pose.imagen[i].visibilidad >= minimo);
}

/**
 * Los 12 puntos que necesita el avatar de Unity, en metros y en el orden que
 * espera EntrenadorController: hombros, codos, muñecas, caderas, rodillas,
 * tobillos (izquierda y derecha). 36 números redondeados a milímetros.
 */
export function puntosAvatar(pose: Pose): number[] {
  const orden = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  return orden.flatMap((i) => {
    const p = pose.mundo[i];
    return [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000, Math.round(p.z * 1000) / 1000];
  });
}
