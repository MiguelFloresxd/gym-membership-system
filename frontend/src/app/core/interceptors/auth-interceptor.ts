import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { Auth } from '../services/auth';
import { CON_CREDENCIAL_KIOSCO, CredencialKiosco } from '../services/credencial-kiosco';
import { CON_CREDENCIAL_ESTACION, CredencialEstacion } from '../services/credencial-estacion';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const credencialKiosco = inject(CredencialKiosco);
  const credencialEstacion = inject(CredencialEstacion);

  // ¿Qué credencial va en esta petición? La del kiosco o la de la estación
  // solo si el servicio lo pidió con su marca; en cualquier otro caso, la
  // sesión del personal.
  const esDelKiosco = req.context.get(CON_CREDENCIAL_KIOSCO);
  const esDeLaEstacion = req.context.get(CON_CREDENCIAL_ESTACION);
  const token = esDelKiosco
    ? credencialKiosco.obtener()
    : esDeLaEstacion
      ? credencialEstacion.obtener()
      : auth.obtenerToken();

  const peticion = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(peticion).pipe(
    catchError((error: HttpErrorResponse) => {
      // La sesión del personal se acabó (pasaron las 24 horas): en vez de
      // dejar la pantalla mostrando errores, se cierra y se va al login.
      if (!esDelKiosco && !esDeLaEstacion && token && (error.status === 401 || auth.tokenVencido())) {
        auth.sesionVencida();
      }
      return throwError(() => error);
    })
  );
};
