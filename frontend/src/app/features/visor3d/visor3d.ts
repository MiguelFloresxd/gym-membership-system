import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { UnityPuente } from '../../core/services/unity-puente';

interface OpcionColor {
  hex: string;
  nombre: string;
}

// Nombres de los GameObject de Unity -> texto para el visitante.
const NOMBRES_PIEZAS: Record<string, string> = {
  Cubo: 'el cubo',
  Esfera: 'la esfera',
  Barra: 'la barra',
  DiscoIzquierdo: 'el disco izquierdo',
  DiscoDerecho: 'el disco derecho',
};

@Component({
  selector: 'app-visor3d',
  templateUrl: './visor3d.html',
  styleUrl: './visor3d.css',
})
export class Visor3d implements AfterViewInit, OnDestroy {
  protected readonly unity = inject(UnityPuente);
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');

  // Los nombres deben coincidir con los GameObject de la escena de Unity.
  protected readonly modelos = ['Mancuerna', 'Cubo', 'Esfera'];

  protected readonly colores: OpcionColor[] = [
    { hex: '#C6FF3D', nombre: 'Lima' },
    { hex: '#FF5A36', nombre: 'Naranja' },
    { hex: '#4FC3F7', nombre: 'Celeste' },
    { hex: '#F3F4EF', nombre: 'Blanco' },
  ];
  protected readonly colorActual = signal(this.colores[0].hex);

  protected readonly listo = computed(() => this.unity.estado() === 'listo');
  protected readonly porcentaje = computed(() => Math.round(this.unity.progreso() * 100));

  protected readonly mensaje = computed(() => {
    const pieza = this.unity.ultimaPiezaTocada();
    if (pieza) {
      const veces = this.unity.toques();
      return `Tocaste ${NOMBRES_PIEZAS[pieza] ?? pieza} (${veces} ${veces === 1 ? 'toque' : 'toques'}).`;
    }
    return this.listo() ? `Viendo: ${this.unity.modelo()}. Toca el modelo para ver sus piezas.` : '';
  });

  // El <canvas> recién existe después de dibujar la vista: por eso aquí y no en ngOnInit.
  ngAfterViewInit(): void {
    void this.unity.iniciar(this.lienzo().nativeElement, {
      modelo: 'Mancuerna',
      color: this.colorActual(),
      autoRotar: true,
    });
  }

  // Al salir de la página se cierra Unity: si no, seguiría usando memoria y GPU.
  ngOnDestroy(): void {
    void this.unity.cerrar();
  }

  protected mostrar(modelo: string): void {
    this.unity.enviar('MostrarModelo', modelo);
  }

  protected pintar(color: OpcionColor): void {
    this.colorActual.set(color.hex);
    this.unity.enviar('CambiarColor', color.hex);
  }

  // El texto del botón cambia cuando Unity CONFIRMA (evento 'autoRotar'), no antes.
  protected alternarGiro(): void {
    this.unity.enviar('SetAutoRotar', String(!this.unity.autoRotar()));
  }

  protected reiniciar(): void {
    this.unity.enviar('Reiniciar');
  }
}
