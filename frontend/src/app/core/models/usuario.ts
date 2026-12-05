import { Rol } from './usuario-sesion';

/** Un usuario tal como lo devuelve GET /api/usuarios. Nunca trae la contraseña. */
export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
  activo: boolean;
  creadoEn: string;
}

/** Lo que se envía al crear (con password) o al editar (sin password). */
export interface DatosUsuario {
  nombre: string;
  email: string;
  rol: Rol;
  password?: string;
}
