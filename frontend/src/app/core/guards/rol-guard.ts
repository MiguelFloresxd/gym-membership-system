import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../services/auth';
import { Rol } from '../models/usuario-sesion';

/**
 * Fábrica de guards por rol: permitirRoles('admin') devuelve un guard que
 * solo deja pasar a un administrador. Va DESPUÉS de authGuard en canActivate
 * (primero "¿hay sesión?", después "¿le toca?").
 *
 * Es una comodidad: esconde pantallas que el usuario no podría usar. La
 * seguridad de verdad está en el backend, que responde 403 aunque alguien
 * escriba la dirección a mano o llame a la API sin pasar por aquí.
 */
export function permitirRoles(...roles: Rol[]): CanActivateFn {
  return () => {
    const auth = inject(Auth);
    const router = inject(Router);

    const rol = auth.usuarioActual()?.rol;
    if (rol && roles.includes(rol)) {
      return true;
    }

    // Sin permiso: a la portada. Una UrlTree es una redirección.
    return router.createUrlTree(['/']);
  };
}
