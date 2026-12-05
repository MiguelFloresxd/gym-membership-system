import { Routes } from '@angular/router';
import { Home } from './features/home/home';
import { Login } from './features/login/login';
import { ListaSocios } from './features/socios/lista-socios/lista-socios';
import { EditorSocio } from './features/socios/editor-socio/editor-socio';
import { FichaSocio } from './features/socios/ficha-socio/ficha-socio';
import { ListaPlanes } from './features/planes/lista-planes/lista-planes';
import { EditorPlan } from './features/planes/editor-plan/editor-plan';
import { ListaMembresias } from './features/membresias/lista-membresias/lista-membresias';
import { MembresiasSocio } from './features/membresias/membresias-socio/membresias-socio';
import { DetalleMembresia } from './features/membresias/detalle-membresia/detalle-membresia';
import { FichaMedicaComponent } from './features/socios/ficha-medica/ficha-medica';
import { RegistroRostro } from './features/socios/registro-rostro/registro-rostro';
import { CheckIn } from './features/check-in/check-in';
import { Reportes } from './features/reportes/reportes';
import { ListaUsuarios } from './features/usuarios/lista-usuarios/lista-usuarios';
import { EditorUsuario } from './features/usuarios/editor-usuario/editor-usuario';
import { EditorConfiguracion } from './features/configuracion/editor-configuracion/editor-configuracion';
import { authGuard } from './core/guards/auth-guard';
import { permitirRoles } from './core/guards/rol-guard';

// Rutas solo para administración: primero authGuard (¿hay sesión?), después
// el guard del rol (¿le toca?). El orden importa: sin sesión no hay rol.
const soloAdmin = [authGuard, permitirRoles('admin')];

export const routes: Routes = [
  { path: '', component: Home, title: 'GymFit360 · Inicio' },

  // Ruta pública con carga diferida (loadComponent): el visor y Unity (varios MB)
  // solo se descargan cuando alguien entra a /visor-3d, no al abrir la página.
  {
    path: 'visor-3d',
    loadComponent: () => import('./features/visor3d/visor3d').then((m) => m.Visor3d),
    title: 'GymFit360 · Equipos en 3D',
  },

  { path: 'login', component: Login, title: 'GymFit360 · Iniciar sesión' },

  // Rutas privadas: authGuard corre antes de construir el componente.
  { path: 'socios', component: ListaSocios, canActivate: [authGuard], title: 'GymFit360 · Socios' },

  // 'socios/nuevo' va ANTES que 'socios/:id'. Angular usa la primera ruta que
  // coincide, y ':id' también aceptaría el texto "nuevo".
  { path: 'socios/nuevo', component: EditorSocio, canActivate: [authGuard], title: 'GymFit360 · Nuevo socio' },
  { path: 'socios/:id', component: EditorSocio, canActivate: [authGuard], title: 'GymFit360 · Editar socio' },
  // La ficha: datos, membresía actual, deuda y asistencia del socio.
  { path: 'socios/:id/ficha', component: FichaSocio, canActivate: [authGuard], title: 'GymFit360 · Ficha del socio' },
  {
    path: 'socios/:id/ficha-medica',
    component: FichaMedicaComponent,
    canActivate: [authGuard],
    title: 'GymFit360 · Ficha Médica',
  },
  // Registro facial: se abre desde la ficha, con recepción presente.
  { path: 'socios/:id/rostro', component: RegistroRostro, canActivate: [authGuard], title: 'GymFit360 · Registrar rostro' },

  // Catálogo de planes: solo administración.
  { path: 'planes', component: ListaPlanes, canActivate: soloAdmin, title: 'GymFit360 · Planes' },
  { path: 'planes/nuevo', component: EditorPlan, canActivate: soloAdmin, title: 'GymFit360 · Nuevo plan' },
  { path: 'planes/:id', component: EditorPlan, canActivate: soloAdmin, title: 'GymFit360 · Editar plan' },

  // Membresías: el listado general y la ficha de un socio. La ficha tiene
  // tres segmentos (socios/:id/membresias), así que no choca con socios/:id.
  { path: 'membresias', component: ListaMembresias, canActivate: [authGuard], title: 'GymFit360 · Membresías' },
  // Una membresía con sus pagos.
  { path: 'membresias/:id', component: DetalleMembresia, canActivate: [authGuard], title: 'GymFit360 · Pagos' },
  {
    path: 'socios/:id/membresias',
    component: MembresiasSocio,
    canActivate: [authGuard],
    title: 'GymFit360 · Membresías del socio',
  },

  // Reportes: solo lectura, una pantalla con cuatro pestañas.
  { path: 'reportes', component: Reportes, canActivate: soloAdmin, title: 'GymFit360 · Reportes' },

  // Usuarios: mismo patrón que socios (nuevo antes que :id).
  { path: 'usuarios', component: ListaUsuarios, canActivate: soloAdmin, title: 'GymFit360 · Usuarios' },
  { path: 'usuarios/nuevo', component: EditorUsuario, canActivate: soloAdmin, title: 'GymFit360 · Nuevo usuario' },
  { path: 'usuarios/:id', component: EditorUsuario, canActivate: soloAdmin, title: 'GymFit360 · Editar usuario' },

  // Configuración: una sola pantalla, sin lista ni :id (es una sola fila).
  { path: 'configuracion', component: EditorConfiguracion, canActivate: soloAdmin, title: 'GymFit360 · Configuración' },

  // La pantalla de la puerta. Se abre en una pestaña aparte (ver app.html) y
  // ocupa toda la ventana. SIN authGuard: no usa la sesión del personal sino
  // su propia credencial de kiosco, que el componente pide al abrirse.
  { path: 'check-in', component: CheckIn, title: 'GymFit360 · Check-in' },

  // Sin guard: funciona sin sesión (modo libre); con sesión, guarda las series del socio.
  // loadComponent: su código se descarga solo al abrir la estación, no con el resto del sistema.
  {
    path: 'estacion',
    loadComponent: () => import('./features/estacion/estacion').then((m) => m.Estacion),
    title: 'GymFit360 · Estación de ejercicio',
  },

  { path: '**', redirectTo: '' },
];
