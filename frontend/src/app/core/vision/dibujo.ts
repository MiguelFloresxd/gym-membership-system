import { Analisis } from './facial';

/**
 * Dibuja las caras sobre un <canvas> del mismo tamaño que la imagen de la
 * cámara. La principal (la que se evalúa) con el color del estado; las demás
 * en gris, para que se vea que se ignoraron.
 */
export function dibujarCaras(lienzo: HTMLCanvasElement, a: Analisis, color: string): void {
  if (lienzo.width !== a.ancho || lienzo.height !== a.alto) {
    lienzo.width = a.ancho;
    lienzo.height = a.alto;
  }
  const ctx = lienzo.getContext('2d')!;
  ctx.clearRect(0, 0, a.ancho, a.alto);
  a.caras.forEach((cara, i) => {
    const principal = i === a.principal;
    ctx.lineWidth = principal ? 4 : 2;
    ctx.strokeStyle = principal ? color : 'rgba(200, 200, 200, 0.6)';
    ctx.strokeRect(cara.x, cara.y, cara.ancho, cara.alto);
    if (principal) {
      ctx.fillStyle = color;
      for (const [x, y] of cara.puntos) ctx.fillRect(x - 3, y - 3, 6, 6);
    }
  });
}
