import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../services/auth';

/**
 * Protege las rutas que requieren sesión iniciada. Además de mirar si hay
 * una sesión, revisa que el token no haya vencido (dura 24 horas): una
 * sesión vencida se borra y se manda al login.
 */
export const authGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);

  if (auth.estaAutenticado() && !auth.tokenVencido()) {
    return true;
  }

  if (auth.estaAutenticado()) {
    auth.sesionVencida(); // borra la sesión y navega al login
    return false;
  }

  router.navigate(['/login']);
  return false;
};
