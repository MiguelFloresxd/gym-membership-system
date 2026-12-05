import { Component, OnInit, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { Socios } from '../../../core/services/socios';
import { Socio } from '../../../core/models/socio';
import { mensajeDeError } from '../../../core/utils/mensaje-error';

@Component({
 selector: 'app-lista-socios',
 imports: [ReactiveFormsModule, RouterLink],
 templateUrl: './lista-socios.html',
 styleUrl: './lista-socios.css',
})
export class ListaSocios implements OnInit {
 private readonly api = inject(Socios);

 protected readonly socios = signal<Socio[]>([]);
 protected readonly cargando = signal(false);
 protected readonly errorMensaje = signal<string | null>(null);
 protected readonly verPapelera = signal(false);

 // Un FormControl suelto, sin formulario alrededor: sirve para un único campo.
 protected readonly buscador = new FormControl('', { nonNullable: true });

 constructor() {
  // valueChanges emite en cada tecla. debounceTime espera 300 ms de silencio
  // antes de consultar, y distinctUntilChanged descarta el valor repetido:
  // sin ellos, escribir "mamani" dispararía seis peticiones.
  this.buscador.valueChanges
   .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
   .subscribe(() => this.cargar());
 }

 // ngOnInit se ejecuta una vez, cuando Angular termina de crear el componente.
 // Es el lugar para pedir los datos iniciales.
 ngOnInit(): void {
  this.cargar();
 }

 cargar(): void {
  this.cargando.set(true);
  this.errorMensaje.set(null);

  this.api
   .listar({ buscar: this.buscador.value.trim(), papelera: this.verPapelera() })
   .subscribe({
    next: (socios) => {
     this.socios.set(socios);
     this.cargando.set(false);
    },
    error: (error) => {
     this.errorMensaje.set(mensajeDeError(error));
     this.cargando.set(false);
    },
   });
 }

 cambiarVista(papelera: boolean): void {
  if (this.verPapelera() === papelera) {
   return;
  }
  this.verPapelera.set(papelera);
  this.cargar();
 }

 eliminar(socio: Socio): void {
  if (!confirm(`¿Enviar a ${socio.nombreCompleto} a la papelera?`)) {
   return;
  }

  this.api.eliminar(socio.id).subscribe({
   // DELETE responde 204 sin cuerpo: no hay nada que leer, solo recargar.
   next: () => this.cargar(),
   error: (error) => this.errorMensaje.set(mensajeDeError(error)),
  });
 }

 restaurar(socio: Socio): void {
  this.api.restaurar(socio.id).subscribe({
   next: () => this.cargar(),
   error: (error) => this.errorMensaje.set(mensajeDeError(error)),
  });
 }

 // La API devuelve la fecha como texto de SQLite ("2026-09-21 16:23:17"),
 // que no es el formato ISO que entiende Date. Se corta a mano.
 protected fechaCorta(valor: string): string {
  const [fecha] = valor.split(' ');
  const [anio, mes, dia] = fecha.split('-');
  return `${dia}/${mes}/${anio}`;
 }
}