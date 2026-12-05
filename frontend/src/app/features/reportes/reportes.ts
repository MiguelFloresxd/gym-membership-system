import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Reportes as ReportesApi } from '../../core/services/reportes';
import { AsistenciaDelDia, EstadoSocio, ReporteAsistencia, ReporteCobros, ReporteMembresias, ReporteVentas } from '../../core/models/reporte';
import { mensajeDeError } from '../../core/utils/mensaje-error';
import { precioSoles } from '../../core/utils/formato-plan';
import { fechaCorta, hoy, sumarDias } from '../../core/utils/formato-fecha';
import { etiquetaEstado } from '../../core/utils/formato-membresia';
import {
  etiquetaEstadoSocio,
  etiquetaMotivo,
  nombreDiaSemana,
  nombreMes,
  porcentaje,
} from '../../core/utils/formato-reporte';
import { descargarCsv } from '../../core/utils/csv';

type Seccion = 'resumen' | 'asistencia' | 'dia' | 'ventas';

// Orden y color de cada estado en el gráfico circular. El color se toma de
// variables CSS (reportes.css), así el gráfico y la leyenda nunca difieren.
const ESTADOS: EstadoSocio[] = ['vigente', 'por-vencer', 'vencida', 'congelada', 'sin-membresia'];

@Component({
  selector: 'app-reportes',
  imports: [RouterLink],
  templateUrl: './reportes.html',
  styleUrl: './reportes.css',
})
export class Reportes implements OnInit {
  private readonly api = inject(ReportesApi);

  protected readonly seccion = signal<Seccion>('resumen');
  protected readonly cargando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);

  // --- Resumen: cobros por mes + estado de membresías ---
  protected readonly meses = signal(6);
  protected readonly cobros = signal<ReporteCobros | null>(null);
  protected readonly membresias = signal<ReporteMembresias | null>(null);

  // --- Asistencia en un rango ---
  protected readonly hasta = signal(hoy());
  protected readonly desde = signal(sumarDias(hoy(), -27));
  protected readonly asistencia = signal<ReporteAsistencia | null>(null);

  // --- Asistencia de un día ---
  protected readonly fechaDia = signal(hoy());
  protected readonly dia = signal<AsistenciaDelDia | null>(null);

  // --- Ventas por usuario ---
  protected readonly ventasDesde = signal(`${hoy().slice(0, 7)}-01`); // del día 1 del mes…
  protected readonly ventasHasta = signal(hoy());                     // …a hoy
  protected readonly vendedor = signal<number | null>(null);          // null = todos
  protected readonly ventas = signal<ReporteVentas | null>(null);
  // Los vendedores para el filtro se toman del primer reporte sin filtrar,
  // así la lista no se achica al elegir uno.
  protected readonly vendedores = signal<{ usuarioId: number; nombre: string }[]>([]);
  /** El que más vendió es el 100 % de la barra. */
  protected readonly maxVendedor = computed(() => Math.max(0, ...(this.ventas()?.porUsuario ?? []).map((u) => u.total)));

  protected readonly hoy = hoy();
  protected readonly estados = ESTADOS;
  protected readonly precioSoles = precioSoles;
  protected readonly fechaCorta = fechaCorta;
  protected readonly nombreMes = nombreMes;
  protected readonly nombreDiaSemana = nombreDiaSemana;
  protected readonly etiquetaEstadoSocio = etiquetaEstadoSocio;
  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly etiquetaMotivo = etiquetaMotivo;
  protected readonly porcentaje = porcentaje;

  // computed(): valores que SALEN de otras signals. Se recalculan solos
  // cuando cambia el reporte; la plantilla solo los muestra.

  /** El mes que más cobró: es el 100 % de la altura de las barras. */
  protected readonly maxCobro = computed(() => Math.max(0, ...(this.cobros()?.meses ?? []).map((m) => m.total)));

  /** Lo cobrado en el mes actual (el último de la lista). */
  protected readonly cobradoEsteMes = computed(() => this.cobros()?.meses.at(-1)?.total ?? 0);

  /** Socios que hoy pueden entrar: vigentes + por vencer. */
  protected readonly sociosActivos = computed(() => {
    const r = this.membresias();
    return r ? r.porEstado.vigente + r.porEstado['por-vencer'] : 0;
  });

  /**
   * El gráfico circular es UN degradado cónico: cada estado ocupa un tramo
   * de la vuelta proporcional a su cantidad. Ej.: "var(--estado-vigente) 0% 45%, ...".
   */
  protected readonly circulo = computed(() => {
    const r = this.membresias();
    if (!r || r.socios === 0) return 'var(--color-surface-alt)';

    let acumulado = 0;
    const tramos = ESTADOS.map((estado) => {
      const inicio = acumulado;
      acumulado += (r.porEstado[estado] / r.socios) * 100;
      return `var(--estado-${estado}) ${inicio}% ${acumulado}%`;
    });
    return `conic-gradient(${tramos.join(', ')})`;
  });

  protected readonly maxDia = computed(() => Math.max(0, ...(this.asistencia()?.dias ?? []).map((d) => d.permitidos)));

  protected readonly maxDiaSemana = computed(() =>
    Math.max(0, ...(this.asistencia()?.porDiaSemana ?? []).map((d) => d.permitidos))
  );

  /** De 05:00 a 22:00: fuera de esas horas el gimnasio está cerrado. */
  protected readonly horas = computed(() => (this.asistencia()?.porHora ?? []).slice(5, 23));

  protected readonly maxHora = computed(() => Math.max(0, ...this.horas().map((h) => h.permitidos)));

  /** El día de la semana con más gente (para la frase de abajo del gráfico). */
  protected readonly diaMasConcurrido = computed(() => {
    const lista = this.asistencia()?.porDiaSemana ?? [];
    return lista.reduce((mejor, d) => (d.permitidos > mejor.permitidos ? d : mejor), lista[0]);
  });

  /** El texto de un <input>: los filtros guardan la fecha en una signal al cambiar. */
  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  /** 1 -> "1 denegado"   ·   3 -> "3 denegados" */
  protected plural(n: number, singular: string, plurales: string): string {
    return `${n} ${n === 1 ? singular : plurales}`;
  }

  /** hoy + n días, para el atajo «Ayer». */
  protected sumarDiasHoy(dias: number): string {
    return sumarDias(this.hoy, dias);
  }

  /** «Actualizar»: vuelve a pedir la pestaña que se está viendo. */
  actualizar(): void {
    const s = this.seccion();
    if (s === 'resumen') this.cargarResumen();
    if (s === 'asistencia') this.cargarAsistencia();
    if (s === 'dia') this.cargarDia();
    if (s === 'ventas') this.cargarVentas();
  }

  ngOnInit(): void {
    this.cargarResumen();
  }

  // Carga perezosa: cada pestaña pide sus datos la PRIMERA vez que se abre.
  // Volver a una pestaña ya cargada no vuelve a pedir nada (para eso está
  // el botón «Actualizar»).
  cambiarSeccion(seccion: Seccion): void {
    this.seccion.set(seccion);
    this.errorMensaje.set(null);
    if (seccion === 'asistencia' && !this.asistencia()) this.cargarAsistencia();
    if (seccion === 'dia' && !this.dia()) this.cargarDia();
    if (seccion === 'ventas' && !this.ventas()) this.cargarVentas();
  }

  // forkJoin lanza las dos peticiones A LA VEZ y avisa cuando terminaron
  // las dos. Una detrás de otra tardaría la suma de ambas.
  cargarResumen(): void {
    this.cargando.set(true);
    this.errorMensaje.set(null);
    forkJoin({ cobros: this.api.cobros(this.meses()), membresias: this.api.membresias() }).subscribe({
      next: ({ cobros, membresias }) => {
        this.cobros.set(cobros);
        this.membresias.set(membresias);
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  cambiarMeses(meses: number): void {
    this.meses.set(meses);
    this.cargarResumen();
  }

  cargarAsistencia(): void {
    this.cargando.set(true);
    this.errorMensaje.set(null);
    this.api.asistencia(this.desde(), this.hasta()).subscribe({
      next: (reporte) => {
        this.asistencia.set(reporte);
        this.cargando.set(false);
      },
      error: (error) => {
        // Aquí llegan los 400 del servidor: rango al revés, de más de 92 días...
        this.errorMensaje.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  /** Atajo: los últimos N días, hoy incluido (por eso N - 1). */
  ultimosDias(dias: number): void {
    this.hasta.set(this.hoy);
    this.desde.set(sumarDias(this.hoy, -(dias - 1)));
    this.cargarAsistencia();
  }

  /** Atajo: del día 1 a HOY (no a fin de mes: no se muestran días que no pasaron). */
  esteMes(): void {
    this.hasta.set(this.hoy);
    this.desde.set(`${this.hoy.slice(0, 7)}-01`);
    this.cargarAsistencia();
  }

  cargarDia(): void {
    this.cargando.set(true);
    this.errorMensaje.set(null);
    this.api.asistenciaDelDia(this.fechaDia()).subscribe({
      next: (reporte) => {
        this.dia.set(reporte);
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  verDia(fecha: string): void {
    this.fechaDia.set(fecha);
    this.seccion.set('dia');
    this.cargarDia();
  }

  /** Guarda en un .csv exactamente las filas que se ven en la tabla. */
  exportarDia(): void {
    const r = this.dia();
    if (!r || r.ingresos.length === 0) return;
    descargarCsv(
      `asistencia_${r.fecha}.csv`,
      ['Hora', 'DNI', 'Socio', 'Resultado', 'Motivo', 'Membresía al ingresar'],
      r.ingresos.map((i) => [
        i.hora,
        i.socioDni,
        i.socioNombre,
        i.resultado === 'permitido' ? 'Permitido' : 'Denegado',
        etiquetaMotivo(i.motivo),
        i.estadoMembresia ? etiquetaEstado(i.estadoMembresia) : 'Sin membresía',
      ])
    );
  }

  cargarVentas(): void {
    this.cargando.set(true);
    this.errorMensaje.set(null);
    this.api.ventas(this.ventasDesde(), this.ventasHasta(), this.vendedor()).subscribe({
      next: (reporte) => {
        this.ventas.set(reporte);
        if (this.vendedor() === null) {
          this.vendedores.set(reporte.porUsuario.map(({ usuarioId, nombre }) => ({ usuarioId, nombre })));
        }
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  /** El <select> entrega texto: "" = todos, "2" = el usuario 2. */
  elegirVendedor(valor: string): void {
    this.vendedor.set(valor === '' ? null : Number(valor));
    this.cargarVentas();
  }

  exportarVentas(): void {
    const r = this.ventas();
    if (!r || r.ventas.length === 0) return;
    descargarCsv(
      `ventas_${r.desde}_${r.hasta}.csv`,
      ['Fecha', 'Socio', 'Plan', 'Vendida por', 'Precio', 'Pagado', 'Saldo'],
      r.ventas.map((v) => [v.fecha, v.socioNombre, v.planNombre, v.vendidaPor, v.precioAcordado, v.totalPagado, v.saldoPendiente])
    );
  }
}
