import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Socios } from '../../../core/services/socios';
import { Documentos } from '../../../core/services/documentos';
import { DatosSocio, Socio } from '../../../core/models/socio';
import { mensajeDeError } from '../../../core/utils/mensaje-error';

// Los seis campos que el backend acepta, en un solo lugar.
const CAMPOS = ['dni', 'nombre', 'paterno', 'materno', 'telefono', 'observaciones'] as const;

/** Lo que se muestra bajo el DNI después de buscarlo. */
interface AvisoDni {
  tipo: 'ok' | 'aviso' | 'error';
  texto: string;
  socioId?: number; // cuando el DNI ya es de un socio: para abrir su ficha
}

/**
* Atiende dos rutas con un solo componente:
* /socios/nuevo -> alta (POST)
* /socios/:id -> edición (GET + PATCH)
* La diferencia la marca la presencia del parámetro :id.
*/
@Component({
 selector: 'app-editor-socio',
 imports: [ReactiveFormsModule, RouterLink],
 templateUrl: './editor-socio.html',
 styleUrl: './editor-socio.css',
})
export class EditorSocio implements OnInit {
 private readonly fb = inject(FormBuilder);
 private readonly api = inject(Socios);
 private readonly documentos = inject(Documentos);
 private readonly router = inject(Router);
 private readonly ruta = inject(ActivatedRoute);

 protected readonly id = signal<number | null>(null);
 protected readonly esEdicion = computed(() => this.id() !== null);
 protected readonly cargando = signal(false);
 protected readonly guardando = signal(false);
 protected readonly errorMensaje = signal<string | null>(null);
 protected readonly consultandoDni = signal(false);
 protected readonly avisoDni = signal<AvisoDni | null>(null);

 // Los mismos límites que valida el backend, para avisar antes de enviar.
 protected readonly formulario = this.fb.nonNullable.group({
  dni: ['', [Validators.required, Validators.maxLength(20)]],
  nombre: ['', [Validators.required, Validators.maxLength(60)]],
  paterno: ['', [Validators.required, Validators.maxLength(60)]],
  materno: ['', [Validators.maxLength(60)]],
  telefono: ['', [Validators.maxLength(30)]],
  observaciones: ['', [Validators.maxLength(500)]],
 });

 // Copia de lo que vino del servidor, para saber qué cambió al guardar.
 private original: Socio | null = null;

 ngOnInit(): void {
  // paramMap lee el ":id" de la ruta. En /socios/nuevo no existe y vale null.
  const parametro = this.ruta.snapshot.paramMap.get('id');
  if (parametro === null) {
   return;
  }

  const id = Number(parametro);
  this.id.set(id);
  this.cargar(id);
 }

 private cargar(id: number): void {
  this.cargando.set(true);

  this.api.obtener(id).subscribe({
   next: (socio) => {
    this.original = socio;
    // patchValue llena el formulario. Los campos opcionales llegan como
    // null desde la API y el formulario trabaja con texto: se convierten.
    this.formulario.patchValue({
     dni: socio.dni,
     nombre: socio.nombre,
     paterno: socio.paterno,
     materno: socio.materno ?? '',
     telefono: socio.telefono ?? '',
     observaciones: socio.observaciones ?? '',
    });
    this.cargando.set(false);
   },
   error: (error) => {
    this.errorMensaje.set(mensajeDeError(error, 'No se encontró el socio.'));
    this.cargando.set(false);
   },
  });
 }

 /**
  * Autocompleta nombre y apellidos con el DNI. Es una comodidad, no un
  * requisito: si no se encuentra o el servicio no responde, se avisa y el
  * formulario sigue abierto para escribir a mano.
  */
 buscarDni(): void {
  const dni = this.formulario.controls.dni.value.trim();
  if (!/^\d{8}$/.test(dni)) {
   this.avisoDni.set({ tipo: 'error', texto: 'Escribe los 8 dígitos del DNI para buscarlo.' });
   return;
  }

  this.consultandoDni.set(true);
  this.avisoDni.set(null);

  this.documentos.consultarDni(dni).subscribe({
   next: (datos) => {
    // patchValue: solo esos tres campos; teléfono y observaciones no se tocan.
    this.formulario.patchValue({ nombre: datos.nombre, paterno: datos.paterno, materno: datos.materno ?? '' });
    this.avisoDni.set({
     tipo: 'ok',
     texto: datos.fuente === 'simulado'
      ? 'Datos de prueba (modo simulado). Revísalos antes de guardar.'
      : 'Datos de RENIEC. Revísalos antes de guardar.',
    });
    this.consultandoDni.set(false);
   },
   error: (error: HttpErrorResponse) => {
    if (error.status === 409) {
     // Ya es socio: no tiene sentido registrarlo otra vez. Se ofrece su ficha.
     this.avisoDni.set({ tipo: 'error', texto: mensajeDeError(error), socioId: error.error?.socioId });
    } else {
     // 404 o 503: se sigue a mano.
     this.avisoDni.set({ tipo: 'aviso', texto: mensajeDeError(error, 'No se pudo consultar el DNI. Escribe los datos a mano.') });
    }
    this.consultandoDni.set(false);
   },
  });
 }

 /** Enter en el DNI busca (en el alta) en lugar de enviar el formulario. */
 alPresionarEnterEnDni(evento: Event): void {
  if (this.esEdicion()) return;
  evento.preventDefault();
  this.buscarDni();
 }

 guardar(): void {
  if (this.formulario.invalid) {
   this.formulario.markAllAsTouched();
   return;
  }

  this.errorMensaje.set(null);
  const id = this.id();

  if (id === null) {
   this.crear();
  } else {
   this.actualizar(id);
  }
 }

 private crear(): void {
  const valores = this.formulario.getRawValue();
  const datos: DatosSocio = {
   dni: valores.dni.trim(),
   nombre: valores.nombre.trim(),
   paterno: valores.paterno.trim(),
   // Un campo opcional vacío se envía como null, no como "".
   materno: valores.materno.trim() || null,
   telefono: valores.telefono.trim() || null,
   observaciones: valores.observaciones.trim() || null,
  };

  this.guardando.set(true);
  this.api.crear(datos).subscribe({
   // Recién creado, se abre su ficha: lo siguiente suele ser contratarle una membresía.
   next: (creado) => this.router.navigate(['/socios', creado.id, 'ficha']),
   error: (error) => {
    // Aquí aterriza el 409 del DNI repetido: se muestra el texto que
    // envió el backend, que ya explica qué hacer.
    this.errorMensaje.set(mensajeDeError(error));
    this.guardando.set(false);
   },
  });
 }

 private actualizar(id: number): void {
  const cambios = this.calcularCambios();

  // PATCH envía solo lo que cambió. Si no cambió nada, no hay petición.
  if (Object.keys(cambios).length === 0) {
   this.errorMensaje.set('No hay cambios que guardar.');
   return;
  }

  this.guardando.set(true);
  this.api.actualizar(id, cambios).subscribe({
   next: () => this.router.navigate(['/socios']),
   error: (error) => {
    this.errorMensaje.set(mensajeDeError(error));
    this.guardando.set(false);
   },
  });
 }

 /** Compara el formulario con lo que vino del servidor, campo por campo. */
 private calcularCambios(): Partial<DatosSocio> {
  const valores = this.formulario.getRawValue();
  const cambios: Partial<DatosSocio> = {};

  for (const campo of CAMPOS) {
   const nuevo = valores[campo].trim();
   const anterior = this.original?.[campo] ?? '';
   if (nuevo !== anterior) {
    cambios[campo] = nuevo === '' ? null : nuevo;
   }
  }

  return cambios;
 }
}
