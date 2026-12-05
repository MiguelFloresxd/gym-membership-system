import { P, Pose, Punto, angulo, anguloConVertical, seVen } from './pose';
import { IdEjercicio, NOMBRES_EJERCICIO } from '../models/estacion';

export type { IdEjercicio };

/**
 * Los cuatro ejercicios que cuenta la estación. Cada uno dice:
 *  - qué ángulo mide (en 3D: de frente, la rodilla de la sentadilla se dobla
 *    HACIA la cámara y en la imagen plana casi no cambia);
 *  - los dos umbrales que forman una repetición, con margen entre ellos
 *    para que el ruido no cuente de más;
 *  - y unas pocas reglas de técnica.
 *
 * Los umbrales salen de medir: un brazo estirado se lee como ~158°, nunca
 * 180°, y una flexión que apunta a la cámara se lee de menos.
 */

/** «Pasar por aquí» y «volver allá» = una repetición. */
interface Umbral {
  ida: (angulo: number, pose: Punto[]) => boolean;
  vuelta: (angulo: number, pose: Punto[]) => boolean;
}

export interface Ejercicio {
  id: IdEjercicio;
  nombre: string;
  instruccion: string;
  necesita: readonly number[]; // puntos que deben verse
  faltaVer: string; // qué decir si no se ven
  medir: (m: Punto[]) => number;
  umbral: Umbral;
  /** En la «ida», ¿el ángulo baja (sentadilla, curl) o sube (press, jumping)? */
  extremo: 'minimo' | 'maximo';
  /** Avisos de técnica. Se revisan en cada cuadro de la repetición. */
  tecnica: (m: Punto[], angulo: number) => string | null;
  /** Al terminar la repetición, con el ángulo extremo que alcanzó. */
  alTerminar?: (extremo: number) => string | null;
}

const promedio = (a: number, b: number) => (a + b) / 2;
const CUERPO = [P.hombroIzq, P.hombroDer, P.caderaIzq, P.caderaDer, P.rodillaIzq, P.rodillaDer, P.tobilloIzq, P.tobilloDer];
const BRAZOS = [P.hombroIzq, P.hombroDer, P.codoIzq, P.codoDer, P.munecaIzq, P.munecaDer];

const rodillas = (m: Punto[]) =>
  promedio(angulo(m[P.caderaIzq], m[P.rodillaIzq], m[P.tobilloIzq]), angulo(m[P.caderaDer], m[P.rodillaDer], m[P.tobilloDer]));
const codos = (m: Punto[]) =>
  promedio(angulo(m[P.hombroIzq], m[P.codoIzq], m[P.munecaIzq]), angulo(m[P.hombroDer], m[P.codoDer], m[P.munecaDer]));
// Brazo respecto del costado: 0° pegado al cuerpo, 180° arriba.
const brazosArriba = (m: Punto[]) =>
  promedio(angulo(m[P.caderaIzq], m[P.hombroIzq], m[P.codoIzq]), angulo(m[P.caderaDer], m[P.hombroDer], m[P.codoDer]));
const centro = (a: Punto, b: Punto): Punto => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, visibilidad: 1 });

export const EJERCICIOS: Ejercicio[] = [
  {
    id: 'sentadilla',
    nombre: NOMBRES_EJERCICIO.sentadilla,
    instruccion: 'Baja como si te sentaras y vuelve a subir. Brazos al frente.',
    necesita: CUERPO,
    faltaVer: 'Aléjate un poco: necesito verte de cuerpo entero.',
    medir: rodillas,
    umbral: { ida: (a) => a < 120, vuelta: (a) => a > 150 },
    extremo: 'minimo',
    tecnica: (m, a) => {
      if (a > 140) return null;
      // Rodillas hacia adentro: más juntas que los tobillos.
      const separacionRodillas = Math.abs(m[P.rodillaIzq].x - m[P.rodillaDer].x);
      const separacionTobillos = Math.abs(m[P.tobilloIzq].x - m[P.tobilloDer].x);
      if (separacionRodillas < separacionTobillos * 0.75) return 'Abre las rodillas: que no se junten.';
      // Pecho muy adelante.
      const torso = anguloConVertical(centro(m[P.caderaIzq], m[P.caderaDer]), centro(m[P.hombroIzq], m[P.hombroDer]));
      if (180 - torso > 50) return 'Mantén el pecho arriba.';
      return null;
    },
    alTerminar: (minimo) => (minimo > 105 ? 'Baja un poco más.' : null),
  },
  {
    id: 'curl',
    nombre: NOMBRES_EJERCICIO.curl,
    instruccion: 'Codos pegados al cuerpo: sube las manos hacia los hombros y baja.',
    necesita: BRAZOS,
    faltaVer: 'Necesito ver tus dos brazos.',
    medir: codos,
    umbral: { ida: (a) => a < 90, vuelta: (a) => a > 140 },
    extremo: 'minimo',
    tecnica: (m) => {
      const izq = anguloConVertical(m[P.hombroIzq], m[P.codoIzq]);
      const der = anguloConVertical(m[P.hombroDer], m[P.codoDer]);
      return Math.max(izq, der) > 40 ? 'Pega los codos al cuerpo.' : null;
    },
  },
  {
    id: 'press',
    nombre: NOMBRES_EJERCICIO.press,
    instruccion: 'Manos a la altura de los hombros: empuja hacia arriba hasta estirar y baja.',
    necesita: BRAZOS,
    faltaVer: 'Necesito ver tus dos brazos.',
    medir: codos,
    // Arriba: brazos estirados Y muñecas por encima de los hombros (y crece hacia abajo).
    umbral: {
      ida: (a, m) => a > 145 && m[P.munecaIzq].y < m[P.hombroIzq].y - 0.1 && m[P.munecaDer].y < m[P.hombroDer].y - 0.1,
      vuelta: (a) => a < 120,
    },
    extremo: 'maximo',
    tecnica: (m) => {
      const izq = angulo(m[P.hombroIzq], m[P.codoIzq], m[P.munecaIzq]);
      const der = angulo(m[P.hombroDer], m[P.codoDer], m[P.munecaDer]);
      return Math.abs(izq - der) > 35 ? 'Sube los dos brazos a la vez.' : null;
    },
  },
  {
    id: 'jumping',
    nombre: NOMBRES_EJERCICIO.jumping,
    instruccion: 'Salta abriendo piernas y subiendo los brazos; vuelve a cerrar.',
    necesita: CUERPO,
    faltaVer: 'Aléjate un poco: necesito verte de cuerpo entero.',
    medir: brazosArriba,
    umbral: { ida: (a) => a > 130, vuelta: (a) => a < 50 },
    extremo: 'maximo',
    tecnica: (m, a) => {
      if (a < 120) return null;
      // Cuánto se abre cada pierna respecto de la vertical, mirando de frente (x, y).
      // Se suman las dos: más estable que comparar con el ancho de la cadera.
      const apertura = (cadera: Punto, tobillo: Punto) =>
        (Math.atan2(Math.abs(tobillo.x - cadera.x), tobillo.y - cadera.y) * 180) / Math.PI;
      const piernas = apertura(m[P.caderaIzq], m[P.tobilloIzq]) + apertura(m[P.caderaDer], m[P.tobilloDer]);
      return piernas < 12 ? 'Abre las piernas al subir los brazos.' : null;
    },
  },
];

const CUADROS_PARA_AVISAR = 4;

export const ejercicioPorId = (id: IdEjercicio) => EJERCICIOS.find((e) => e.id === id)!;

export interface EstadoContador {
  repeticiones: number;
  correctas: number;
  angulo: number | null; // ya suavizado
  fase: 'inicio' | 'ida' | 'vuelta';
  aviso: string | null; // el último aviso de técnica
  falta: string | null; // qué no se ve
}

/**
 * Cuenta repeticiones con una máquina de dos estados:
 *   inicio/vuelta --(cumple «ida»)--> ida --(cumple «vuelta»)--> vuelta (+1)
 * Una repetición es «correcta» si no tuvo avisos de técnica.
 */
export class Contador {
  private suavizado: number | null = null;
  private fase: EstadoContador['fase'] = 'inicio';
  private avisoEnEstaRepeticion: string | null = null;
  private extremo = 0;
  // Un aviso de técnica tiene que repetirse unos cuadros seguidos: un solo
  // cuadro raro (MediaPipe a veces confunde una pierna) no debe regañar a nadie.
  private posibleAviso: string | null = null;
  private cuadrosSeguidos = 0;
  repeticiones = 0;
  correctas = 0;
  aviso: string | null = null;
  falta: string | null = null;

  constructor(readonly ejercicio: Ejercicio) {}

  procesar(pose: Pose | null): EstadoContador {
    const e = this.ejercicio;
    this.falta = !pose ? 'Ponte frente a la cámara.' : !seVen(pose, e.necesita) ? e.faltaVer : null;
    if (pose && !this.falta) {
      const m = pose.mundo;
      const medido = e.medir(m);
      // Suavizado exponencial: mitad el valor nuevo, mitad el anterior.
      this.suavizado = this.suavizado === null ? medido : 0.5 * medido + 0.5 * this.suavizado;
      const a = this.suavizado;

      if (this.fase !== 'ida' && e.umbral.ida(a, m)) {
        this.fase = 'ida';
        this.extremo = a;
        this.avisoEnEstaRepeticion = null;
      } else if (this.fase === 'ida') {
        this.extremo = e.extremo === 'minimo' ? Math.min(this.extremo, a) : Math.max(this.extremo, a);
        if (e.umbral.vuelta(a, m)) {
          this.fase = 'vuelta';
          const final = e.alTerminar?.(this.extremo) ?? null;
          if (final) this.avisoEnEstaRepeticion = final;
          this.repeticiones++;
          if (!this.avisoEnEstaRepeticion) this.correctas++;
          this.aviso = this.avisoEnEstaRepeticion;
        }
      }
      if (this.fase === 'ida') {
        const t = e.tecnica(m, a);
        this.cuadrosSeguidos = t && t === this.posibleAviso ? this.cuadrosSeguidos + 1 : t ? 1 : 0;
        this.posibleAviso = t;
        if (t && this.cuadrosSeguidos >= CUADROS_PARA_AVISAR) {
          this.avisoEnEstaRepeticion = t;
          this.aviso = t;
        }
      }
    }
    return {
      repeticiones: this.repeticiones,
      correctas: this.correctas,
      angulo: this.suavizado === null ? null : Math.round(this.suavizado),
      fase: this.fase,
      aviso: this.aviso,
      falta: this.falta,
    };
  }
}
