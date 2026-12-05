import { HUESOS, Pose } from './pose';

/**
 * Dibuja el esqueleto sobre un <canvas> del tamaño de la imagen de la cámara.
 * Los huesos de la parte que mide el ejercicio van resaltados.
 */
export function dibujarEsqueleto(lienzo: HTMLCanvasElement, ancho: number, alto: number, pose: Pose | null, color: string, resaltar: readonly number[] = []): void {
  if (lienzo.width !== ancho || lienzo.height !== alto) {
    lienzo.width = ancho;
    lienzo.height = alto;
  }
  const ctx = lienzo.getContext('2d')!;
  ctx.clearRect(0, 0, ancho, alto);
  if (!pose) return;
  const p = pose.imagen;
  ctx.lineCap = 'round';
  for (const [a, b] of HUESOS) {
    if (p[a].visibilidad < 0.5 || p[b].visibilidad < 0.5) continue;
    const fuerte = resaltar.includes(a) && resaltar.includes(b);
    ctx.strokeStyle = fuerte ? color : 'rgba(243, 244, 239, 0.75)';
    ctx.lineWidth = fuerte ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(p[a].x * ancho, p[a].y * alto);
    ctx.lineTo(p[b].x * ancho, p[b].y * alto);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  for (const [a, b] of HUESOS) {
    for (const i of [a, b]) {
      if (p[i].visibilidad < 0.5) continue;
      ctx.beginPath();
      ctx.arc(p[i].x * ancho, p[i].y * alto, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
