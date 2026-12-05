import { DatosFichaMedica, EstadoAptitud } from '../models/ficha-medica';

const ETIQUETAS_APTITUD: Record<EstadoAptitud, string> = {
  apto: 'Apto',
  requiere_evaluacion: 'Requiere evaluación médica',
  con_restricciones: 'Con restricciones',
};

const DESCRIPCIONES_APTITUD: Record<EstadoAptitud, string> = {
  apto: 'Apto para todo tipo de actividad física y sobrecarga progresiva.',
  requiere_evaluacion: 'Requiere constancia o evaluación de un especialista antes de entrenar.',
  con_restricciones: 'Entrenamiento moderado con pausas controladas y cuidado biomecánico.',
};

export function etiquetaAptitud(estado: EstadoAptitud): string {
  return ETIQUETAS_APTITUD[estado] ?? 'Sin definir';
}

export function descripcionAptitud(estado: EstadoAptitud): string {
  return DESCRIPCIONES_APTITUD[estado] ?? '';
}

export interface ResultadoEvaluacion {
  estado: EstadoAptitud;
  motivo: string;
  nivel: 'verde' | 'ambar' | 'rojo';
  icono: string;
}

/**
 * Evalúa automáticamente la aptitud física del socio en tiempo real.
 * No requiere que el usuario seleccione el estado manualmente.
 */
export function evaluarAptitudClinica(datos: Partial<DatosFichaMedica>): ResultadoEvaluacion {
  const motivosRojos: string[] = [];
  if (datos.dolorPecho) motivosRojos.push('dolor u opresión en el pecho');
  if (datos.problemaCardiaco) motivosRojos.push('antecedente cardíaco');
  if (datos.mareosDesmayos) motivosRojos.push('mareos o pérdida del conocimiento');
  if (datos.cirugiaReciente) motivosRojos.push('cirugía mayor reciente');

  if (motivosRojos.length > 0) {
    return {
      estado: 'requiere_evaluacion',
      nivel: 'rojo',
      icono: '🔴',
      motivo: `Factores de riesgo crítico detectados (${motivosRojos.join(', ')}). Se requiere certificado o autorización médica antes de iniciar cargas.`,
    };
  }

  const motivosAmbar: string[] = [];
  if (datos.hipertension) motivosAmbar.push('hipertensión arterial');
  if (datos.problemaArticular) motivosAmbar.push('lesión o problema articular/columna');
  if (datos.condicionesMedicas && datos.condicionesMedicas.trim().length > 0) {
    motivosAmbar.push('condición preexistente reportada');
  }
  if (datos.medicamentos && datos.medicamentos.trim().length > 0) {
    motivosAmbar.push('medicación habitual');
  }

  if (motivosAmbar.length > 0) {
    return {
      estado: 'con_restricciones',
      nivel: 'ambar',
      icono: '🟡',
      motivo: `Condición de salud controlada (${motivosAmbar.join(', ')}). Apto para entrenamiento con pausas obligatorias y control biomecánico.`,
    };
  }

  return {
    estado: 'apto',
    nivel: 'verde',
    icono: '🟢',
    motivo: 'Sin factores de riesgo clínico identificados en el cuestionario. Apto para entrenamiento libre.',
  };
}
