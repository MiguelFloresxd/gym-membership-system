/**
 * Los dos avisos sonoros del check-in, sintetizados con Web Audio: las
 * mismas notas que SonidosCheckIn.cs del sistema original. No hay archivos
 * de audio que distribuir ni que se puedan perder.
 *
 * Concedido: dos notas ascendentes cortas. Denegado: una nota grave y más
 * larga, para que se distinga de espaldas y a tres metros.
 */
type Tono = [hz: number, ms: number]; // hz 0 = silencio

const PERMITIDO: Tono[] = [[880, 90], [0, 30], [1320, 130]];
const DENEGADO: Tono[] = [[220, 260], [0, 60], [196, 320]];

let contexto: AudioContext | null = null;

/**
 * Los navegadores no dejan sonar nada hasta que la persona interactúa con
 * la página. La primera tecla que se presiona en el check-in llama a esta
 * función y "desbloquea" el audio para el resto de la sesión.
 */
export function desbloquearSonido(): void {
  contexto ??= new AudioContext();
  if (contexto.state === 'suspended') {
    void contexto.resume();
  }
}

export function sonarPermitido(): void {
  reproducir(PERMITIDO);
}

export function sonarDenegado(): void {
  reproducir(DENEGADO);
}

function reproducir(tonos: Tono[]): void {
  if (!contexto) return; // todavía no hubo interacción: se omite sin error

  let inicio = contexto.currentTime;
  for (const [hz, ms] of tonos) {
    const duracion = ms / 1000;
    if (hz > 0) {
      const oscilador = contexto.createOscillator();
      const volumen = contexto.createGain();
      oscilador.frequency.value = hz;

      // Rampa de 5 ms al entrar y al salir: sin ella, cortar la onda a
      // mitad de ciclo suena como un chasquido en los parlantes.
      volumen.gain.setValueAtTime(0, inicio);
      volumen.gain.linearRampToValueAtTime(0.28, inicio + 0.005);
      volumen.gain.setValueAtTime(0.28, inicio + duracion - 0.005);
      volumen.gain.linearRampToValueAtTime(0, inicio + duracion);

      oscilador.connect(volumen).connect(contexto.destination);
      oscilador.start(inicio);
      oscilador.stop(inicio + duracion);
    }
    inicio += duracion;
  }
}
