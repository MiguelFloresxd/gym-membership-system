/**
 * Evalúa automáticamente la aptitud física del socio basándose en el
 * cuestionario clínico (PAR-Q) y los antecedentes de salud.
 * 
 * Reglas clínicas:
 * - 🔴 Requiere evaluación médica: Factores de riesgo cardiovascular o posquirúrgico crítico.
 * - 🟡 Con restricciones: Condiciones crónicas controladas (hipertensión, lesiones articulares, medicación diaria).
 * - 🟢 Apto: Sin antecedentes de riesgo detectados.
 */
function calcularEstadoAptitud(datos) {
  const dolorPecho = Boolean(datos.dolorPecho);
  const problemaCardiaco = Boolean(datos.problemaCardiaco);
  const mareosDesmayos = Boolean(datos.mareosDesmayos);
  const cirugiaReciente = Boolean(datos.cirugiaReciente);

  // 1. Riesgos mayores: evaluación médica previa obligatoria
  if (dolorPecho || problemaCardiaco || mareosDesmayos || cirugiaReciente) {
    return 'requiere_evaluacion';
  }

  const hipertension = Boolean(datos.hipertension);
  const problemaArticular = Boolean(datos.problemaArticular);
  const tieneCondiciones = Boolean(datos.condicionesMedicas && datos.condicionesMedicas.trim().length > 0);
  const tieneMedicamentos = Boolean(datos.medicamentos && datos.medicamentos.trim().length > 0);

  // 2. Riesgos moderados / controlados: apto con pautas y pausas
  if (hipertension || problemaArticular || tieneCondiciones || tieneMedicamentos) {
    return 'con_restricciones';
  }

  // 3. Sin antecedentes de riesgo: aptitud completa
  return 'apto';
}

module.exports = { calcularEstadoAptitud };
