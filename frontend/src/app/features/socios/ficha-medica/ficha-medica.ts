import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Socios } from '../../../core/services/socios';
import { FichasMedicas } from '../../../core/services/fichas-medicas';
import { Socio } from '../../../core/models/socio';
import { FichaMedica, GrupoSanguineo } from '../../../core/models/ficha-medica';
import { mensajeDeError } from '../../../core/utils/mensaje-error';
import {
  ResultadoEvaluacion,
  descripcionAptitud,
  etiquetaAptitud,
  evaluarAptitudClinica,
} from '../../../core/utils/formato-salud';

/**
 * /socios/:id/ficha-medica
 * Ficha clínica con Cuestionario PAR-Q que calcula automáticamente la aptitud física.
 */
@Component({
  selector: 'app-ficha-medica',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './ficha-medica.html',
  styleUrl: './ficha-medica.css',
})
export class FichaMedicaComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly ruta = inject(ActivatedRoute);
  private readonly apiSocios = inject(Socios);
  private readonly apiFichas = inject(FichasMedicas);

  protected socioId = 0;
  protected readonly socio = signal<Socio | null>(null);
  protected readonly ficha = signal<FichaMedica | null>(null);
  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);
  protected readonly exitoMensaje = signal<string | null>(null);

  // Evaluación en tiempo real calculada automáticamente según las respuestas
  protected readonly evaluacionActual = signal<ResultadoEvaluacion>(evaluarAptitudClinica({}));

  protected readonly gruposSanguineos: GrupoSanguineo[] = [
    'O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'desconocido',
  ];

  protected readonly formulario = this.fb.group({
    // Preguntas clínicas (Cuestionario PAR-Q)
    dolorPecho: this.fb.nonNullable.control(false),
    problemaCardiaco: this.fb.nonNullable.control(false),
    mareosDesmayos: this.fb.nonNullable.control(false),
    cirugiaReciente: this.fb.nonNullable.control(false),
    hipertension: this.fb.nonNullable.control(false),
    problemaArticular: this.fb.nonNullable.control(false),

    // Datos clínicos generales
    grupoSanguineo: this.fb.control<GrupoSanguineo | null>(null),
    alergias: this.fb.control<string | null>(null),
    condicionesMedicas: this.fb.control<string | null>(null),
    medicamentos: this.fb.control<string | null>(null),

    // Contacto de emergencia (Obligatorio)
    contactoEmergenciaNombre: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(100)]),
    contactoEmergenciaTelefono: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(30)]),
    contactoEmergenciaParentesco: this.fb.control<string | null>(null),

    observaciones: this.fb.control<string | null>(null),
  });

  protected readonly etiquetaAptitud = etiquetaAptitud;
  protected readonly descripcionAptitud = descripcionAptitud;

  ngOnInit(): void {
    this.socioId = Number(this.ruta.snapshot.paramMap.get('id'));
    this.cargar();

    // Recalcular automáticamente en tiempo real ante cualquier cambio en el formulario
    this.formulario.valueChanges.subscribe(() => {
      this.actualizarEvaluacion();
    });
  }

  private actualizarEvaluacion(): void {
    const val = this.formulario.getRawValue();
    this.evaluacionActual.set(
      evaluarAptitudClinica({
        dolorPecho: val.dolorPecho,
        problemaCardiaco: val.problemaCardiaco,
        mareosDesmayos: val.mareosDesmayos,
        cirugiaReciente: val.cirugiaReciente,
        hipertension: val.hipertension,
        problemaArticular: val.problemaArticular,
        condicionesMedicas: val.condicionesMedicas,
        medicamentos: val.medicamentos,
      })
    );
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorMensaje.set(null);

    this.apiSocios.obtener(this.socioId).subscribe({
      next: (s) => this.socio.set(s),
      error: (err) => this.errorMensaje.set(mensajeDeError(err, 'No se encontró el socio.')),
    });

    this.apiFichas.obtener(this.socioId).subscribe({
      next: (f) => {
        this.ficha.set(f);
        if (f) {
          this.formulario.patchValue({
            dolorPecho: f.dolorPecho,
            problemaCardiaco: f.problemaCardiaco,
            mareosDesmayos: f.mareosDesmayos,
            cirugiaReciente: f.cirugiaReciente,
            hipertension: f.hipertension,
            problemaArticular: f.problemaArticular,
            grupoSanguineo: f.grupoSanguineo,
            alergias: f.alergias,
            condicionesMedicas: f.condicionesMedicas,
            medicamentos: f.medicamentos,
            contactoEmergenciaNombre: f.contactoEmergenciaNombre,
            contactoEmergenciaTelefono: f.contactoEmergenciaTelefono,
            contactoEmergenciaParentesco: f.contactoEmergenciaParentesco,
            observaciones: f.observaciones,
          });
        }
        this.actualizarEvaluacion();
        this.cargando.set(false);
      },
      error: (err) => {
        this.errorMensaje.set(mensajeDeError(err));
        this.cargando.set(false);
      },
    });
  }

  guardar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const val = this.formulario.getRawValue();
    const evaluacion = this.evaluacionActual();

    this.guardando.set(true);
    this.errorMensaje.set(null);
    this.exitoMensaje.set(null);

    this.apiFichas
      .guardar(this.socioId, {
        dolorPecho: val.dolorPecho,
        problemaCardiaco: val.problemaCardiaco,
        mareosDesmayos: val.mareosDesmayos,
        cirugiaReciente: val.cirugiaReciente,
        hipertension: val.hipertension,
        problemaArticular: val.problemaArticular,
        grupoSanguineo: val.grupoSanguineo,
        alergias: val.alergias,
        condicionesMedicas: val.condicionesMedicas,
        medicamentos: val.medicamentos,
        contactoEmergenciaNombre: val.contactoEmergenciaNombre,
        contactoEmergenciaTelefono: val.contactoEmergenciaTelefono,
        contactoEmergenciaParentesco: val.contactoEmergenciaParentesco,
        estadoAptitud: evaluacion.estado, // Se envía el estado calculado automáticamente
        observaciones: val.observaciones,
      })
      .subscribe({
        next: (f) => {
          this.ficha.set(f);
          this.guardando.set(false);
          this.exitoMensaje.set(
            `Ficha médica guardada. El sistema clasificó al socio como "${this.etiquetaAptitud(f.estadoAptitud)}".`
          );
          setTimeout(() => this.exitoMensaje.set(null), 5000);
        },
        error: (err) => {
          this.errorMensaje.set(mensajeDeError(err));
          this.guardando.set(false);
        },
      });
  }
}
