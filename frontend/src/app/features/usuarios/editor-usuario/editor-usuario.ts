import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Usuarios } from '../../../core/services/usuarios';
import { Auth } from '../../../core/services/auth';
import { Usuario } from '../../../core/models/usuario';
import { Rol } from '../../../core/models/usuario-sesion';
import { mensajeDeError } from '../../../core/utils/mensaje-error';
import { OPCIONES_ROL } from '../../../core/utils/formato-usuario';

// La misma regla que el backend (usuarios.controller.js).
const LONGITUD_MINIMA_PASSWORD = 8;

/**
 * Atiende dos rutas, como el editor de socios:
 *   /usuarios/nuevo -> alta    (POST, con contraseña)
 *   /usuarios/:id   -> edición (PATCH de nombre, email y rol)
 * En la edición, la contraseña va en una tarjeta aparte con su propio
 * botón: es otra acción (POST /api/usuarios/:id/password).
 */
@Component({
  selector: 'app-editor-usuario',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './editor-usuario.html',
  styleUrl: './editor-usuario.css',
})
export class EditorUsuario implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(Usuarios);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);

  protected readonly id = signal<number | null>(null);
  protected readonly esEdicion = computed(() => this.id() !== null);
  protected readonly cargando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);

  protected readonly opcionesRol = OPCIONES_ROL;
  protected readonly minimo = LONGITUD_MINIMA_PASSWORD;

  protected readonly formulario = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email]],
    rol: ['recepcion' as Rol, [Validators.required]],
    // Solo se usa al crear. En la edición se deshabilita (ver ngOnInit) y un
    // control deshabilitado no cuenta para la validez del formulario.
    password: ['', [Validators.required, Validators.minLength(LONGITUD_MINIMA_PASSWORD)]],
  });

  // Tarjeta "Cambiar contraseña" (solo en la edición).
  protected readonly formPassword = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(LONGITUD_MINIMA_PASSWORD)]],
  });
  protected readonly cambiandoPassword = signal(false);
  protected readonly avisoPassword = signal<{ ok: boolean; texto: string } | null>(null);

  private original: Usuario | null = null;

  ngOnInit(): void {
    const parametro = this.ruta.snapshot.paramMap.get('id');
    if (parametro === null) {
      return;
    }

    const id = Number(parametro);
    this.id.set(id);
    this.formulario.controls.password.disable();
    this.cargar(id);
  }

  private cargar(id: number): void {
    this.cargando.set(true);
    this.api.obtener(id).subscribe({
      next: (usuario) => {
        this.original = usuario;
        this.formulario.patchValue({ nombre: usuario.nombre, email: usuario.email, rol: usuario.rol });
        this.cargando.set(false);
      },
      error: (error) => {
        this.errorMensaje.set(mensajeDeError(error, 'No se encontró el usuario.'));
        this.cargando.set(false);
      },
    });
  }

  guardar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    this.errorMensaje.set(null);
    const id = this.id();
    const valores = this.formulario.getRawValue();
    const datos = { nombre: valores.nombre.trim(), email: valores.email.trim(), rol: valores.rol };

    this.guardando.set(true);

    const peticion =
      id === null ? this.api.crear({ ...datos, password: valores.password }) : this.api.actualizar(id, datos);

    peticion.subscribe({
      next: (usuario) => {
        // Si el administrador se editó a sí mismo, la barra debe mostrar su
        // nombre y su rol nuevos sin esperar al próximo inicio de sesión.
        this.auth.actualizarSiEsLaSesion(usuario);
        this.router.navigate(['/usuarios']);
      },
      error: (error) => {
        // 409: email repetido o "es el único administrador activo".
        this.errorMensaje.set(mensajeDeError(error));
        this.guardando.set(false);
      },
    });
  }

  cambiarPassword(): void {
    const id = this.id();
    if (id === null || this.formPassword.invalid) {
      this.formPassword.markAllAsTouched();
      return;
    }

    this.cambiandoPassword.set(true);
    this.avisoPassword.set(null);

    this.api.cambiarPassword(id, this.formPassword.getRawValue().password).subscribe({
      next: () => {
        this.formPassword.reset();
        this.avisoPassword.set({ ok: true, texto: `Contraseña cambiada. Avísale a ${this.original?.nombre ?? 'la persona'}.` });
        this.cambiandoPassword.set(false);
      },
      error: (error) => {
        this.avisoPassword.set({ ok: false, texto: mensajeDeError(error) });
        this.cambiandoPassword.set(false);
      },
    });
  }
}
