/** Los dos roles del personal. Coinciden con el CHECK de la tabla usuarios. */
export type Rol = 'admin' | 'recepcion';

export interface UsuarioSesion {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
}

export interface RespuestaLogin {
  token: string;
  usuario: UsuarioSesion;
}
