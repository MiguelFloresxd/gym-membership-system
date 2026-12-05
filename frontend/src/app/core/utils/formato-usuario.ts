import { Rol } from '../models/usuario-sesion';

const ROLES: Record<Rol, string> = {
  admin: 'Administrador',
  recepcion: 'Recepción',
};

/** 'recepcion' -> "Recepción" */
export function etiquetaRol(rol: Rol): string {
  return ROLES[rol];
}

/** Para los <select>: en el mismo orden en que se muestran. */
export const OPCIONES_ROL: { valor: Rol; texto: string }[] = [
  { valor: 'recepcion', texto: ROLES.recepcion },
  { valor: 'admin', texto: ROLES.admin },
];
