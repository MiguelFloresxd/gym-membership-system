import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TiposMembresia } from '../../core/services/tipos-membresia';
import { PlanPublico } from '../../core/models/tipo-membresia';
import { precioSoles } from '../../core/utils/formato-plan';
import { ConfiguracionApi } from '../../core/services/configuracion';
import { ConfiguracionPublica } from '../../core/models/configuracion';

interface Servicio {
  icono: string;
  titulo: string;
  descripcion: string;
}

/** Lo que dibuja cada tarjeta de la sección de planes. */
interface TarjetaPlan {
  id: number;
  nombre: string;
  precio: string;
  periodo: string;
  beneficios: string[];
  destacado: boolean;
}

/**
 * Texto comercial de cada plan. No está en la base de datos porque no lo
 * administra recepción: es contenido de la página. Lo que SÍ viene de la
 * base (precio, duración, horario) se actualiza solo cuando alguien edita
 * el plan en el catálogo. Un plan nuevo sin entrada aquí se muestra igual,
 * solo con los datos de la base.
 */
const TEXTO_COMERCIAL: Record<string, { beneficios: string[]; destacado?: boolean }> = {
  'Básico': { beneficios: ['Acceso a sala de musculación', '1 clase grupal por semana'] },
  'Premium': { beneficios: ['Clases grupales ilimitadas', 'Evaluación física mensual'], destacado: true },
  'VIP': { beneficios: ['Todo lo incluido en Premium', 'Entrenador personal 2 veces por semana', 'Plan nutricional'] },
};

function aTarjeta(plan: PlanPublico): TarjetaPlan {
  const comercial = TEXTO_COMERCIAL[plan.nombre];
  const horario = plan.horarioInicio && plan.horarioFin
    ? `Horario de ${plan.horarioInicio} a ${plan.horarioFin}`
    : 'Acceso en horario completo';
  return {
    id: plan.id,
    nombre: plan.nombre,
    precio: precioSoles(plan.precioBase),
    periodo: plan.meses === 1 ? '/mes' : `/${plan.meses} meses`,
    beneficios: [horario, ...(comercial?.beneficios ?? [])],
    destacado: comercial?.destacado ?? false,
  };
}

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home implements OnInit {
  private readonly api = inject(TiposMembresia);
  private readonly configuracion = inject(ConfiguracionApi);

  // Nombre, domicilio y teléfono: los edita el administrador en Configuración.
  // Mientras no llegan (o si fallan), el pie muestra el nombre de siempre.
  protected readonly gimnasio = signal<ConfiguracionPublica>({ nombreGimnasio: 'GymFit360', domicilio: null, telefono: null });

  protected readonly estadisticas = [
    { valor: '850+', etiqueta: 'Socios activos' },
    { valor: '12', etiqueta: 'Entrenadores certificados' },
    { valor: '9', etiqueta: 'Años de trayectoria' },
  ];

  protected readonly servicios: Servicio[] = [
    {
      icono: '🏋️‍♀️',
      titulo: 'Musculación',
      descripcion: 'Sala equipada con máquinas de última generación y zona de pesas libres.',
    },
    {
      icono: '🏃',
      titulo: 'Clases grupales',
      descripcion: 'Box, spinning, funcional y zumba todos los días, en horarios flexibles.',
    },
    {
      icono: '🧘‍♀️',
      titulo: 'Bienestar',
      descripcion: 'Yoga, movilidad y recuperación activa guiadas por especialistas.',
    },
    {
      icono: '🎯',
      titulo: 'Entrenamiento personal',
      descripcion: 'Coaches certificados diseñan un plan a la medida de tus objetivos.',
    },
  ];

  // Los planes ya no están escritos aquí: vienen de GET /api/planes-publicos.
  private readonly planes = signal<PlanPublico[]>([]);
  protected readonly tarjetas = computed(() => this.planes().map(aTarjeta));
  protected readonly cargandoPlanes = signal(true);
  protected readonly errorPlanes = signal(false);

  ngOnInit(): void {
    this.configuracion.publica().subscribe({
      next: (datos) => this.gimnasio.set(datos),
      error: () => {}, // la portada sigue funcionando con el nombre por defecto
    });
    this.api.listarPublicos().subscribe({
      next: (planes) => {
        this.planes.set(planes);
        this.cargandoPlanes.set(false);
      },
      // La portada la ve cualquier visitante: no se le muestra el detalle
      // técnico del error, solo que los planes no están disponibles.
      error: () => {
        this.errorPlanes.set(true);
        this.cargandoPlanes.set(false);
      },
    });
  }
}
