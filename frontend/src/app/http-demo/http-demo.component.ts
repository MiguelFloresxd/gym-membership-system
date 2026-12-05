import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TareasService } from '../tareas.service'; // Asegúrate de que la ruta apunte correctamente a donde guardaste tu servicio

@Component({
  selector: 'app-http-demo',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './http-demo.component.html'
})
export class HttpDemoComponent {
  idSeleccionado = 1;
  titulo = '';
  completada = false;
  respuesta: any = null;

  constructor(private tareasService: TareasService) {}

  onGetTodas() {
    this.tareasService.listar().subscribe(data => this.respuesta = data);
  }

  onGetUna() {
    this.tareasService.obtener(this.idSeleccionado).subscribe(data => this.respuesta = data);
  }

  onPost() {
    this.tareasService.crear({ titulo: this.titulo }).subscribe(data => this.respuesta = data);
  }

  onPut() {
    this.tareasService.reemplazar(this.idSeleccionado, { titulo: this.titulo, completada: this.completada })
      .subscribe(data => this.respuesta = data);
  }

  onPatch() {
    this.tareasService.actualizarParcial(this.idSeleccionado, { completada: this.completada })
      .subscribe(data => this.respuesta = data);
  }

  onDelete() {
    this.tareasService.eliminar(this.idSeleccionado).subscribe(data => this.respuesta = data);
  }
}
