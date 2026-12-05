const db = require('../db');

function aRespuesta(fila) {
  if (!fila) return null;
  return {
    id: fila.id,
    socioId: fila.socio_id,
    dolorPecho: db.aBooleano(fila.dolor_pecho),
    problemaCardiaco: db.aBooleano(fila.problema_cardiaco),
    mareosDesmayos: db.aBooleano(fila.mareos_desmayos),
    cirugiaReciente: db.aBooleano(fila.cirugia_reciente),
    hipertension: db.aBooleano(fila.hipertension),
    problemaArticular: db.aBooleano(fila.problema_articular),
    grupoSanguineo: fila.grupo_sanguineo || null,
    alergias: fila.alergias || null,
    condicionesMedicas: fila.condiciones_medicas || null,
    medicamentos: fila.medicamentos || null,
    contactoEmergenciaNombre: fila.contacto_emergencia_nombre,
    contactoEmergenciaTelefono: fila.contacto_emergencia_telefono,
    contactoEmergenciaParentesco: fila.contacto_emergencia_parentesco || null,
    estadoAptitud: fila.estado_aptitud,
    observaciones: fila.observaciones || null,
    actualizadoEn: db.aFechaTexto(fila.actualizado_en),
    creadoEn: db.aFechaTexto(fila.creado_en),
  };
}

const FichaMedicaModel = {
  async buscarPorSocioId(socioId) {
    const fila = await db.unaFila('SELECT * FROM fichas_medicas WHERE socio_id = ?', [socioId]);
    return aRespuesta(fila);
  },

  // Upsert: crea o actualiza la ficha del socio
  async guardar(socioId, {
    dolorPecho,
    problemaCardiaco,
    mareosDesmayos,
    cirugiaReciente,
    hipertension,
    problemaArticular,
    grupoSanguineo,
    alergias,
    condicionesMedicas,
    medicamentos,
    contactoEmergenciaNombre,
    contactoEmergenciaTelefono,
    contactoEmergenciaParentesco,
    estadoAptitud,
    observaciones,
  }) {
    const fila = await db.unaFila(
      `INSERT INTO fichas_medicas (
         socio_id,
         dolor_pecho, problema_cardiaco, mareos_desmayos, cirugia_reciente, hipertension, problema_articular,
         grupo_sanguineo, alergias, condiciones_medicas, medicamentos,
         contacto_emergencia_nombre, contacto_emergencia_telefono, contacto_emergencia_parentesco,
         estado_aptitud, observaciones, actualizado_en
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (now() AT TIME ZONE 'utc'))
       ON CONFLICT (socio_id) DO UPDATE SET
         dolor_pecho = EXCLUDED.dolor_pecho,
         problema_cardiaco = EXCLUDED.problema_cardiaco,
         mareos_desmayos = EXCLUDED.mareos_desmayos,
         cirugia_reciente = EXCLUDED.cirugia_reciente,
         hipertension = EXCLUDED.hipertension,
         problema_articular = EXCLUDED.problema_articular,
         grupo_sanguineo = EXCLUDED.grupo_sanguineo,
         alergias = EXCLUDED.alergias,
         condiciones_medicas = EXCLUDED.condiciones_medicas,
         medicamentos = EXCLUDED.medicamentos,
         contacto_emergencia_nombre = EXCLUDED.contacto_emergencia_nombre,
         contacto_emergencia_telefono = EXCLUDED.contacto_emergencia_telefono,
         contacto_emergencia_parentesco = EXCLUDED.contacto_emergencia_parentesco,
         estado_aptitud = EXCLUDED.estado_aptitud,
         observaciones = EXCLUDED.observaciones,
         actualizado_en = (now() AT TIME ZONE 'utc')
       RETURNING *`,
      [
        socioId,
        Boolean(dolorPecho),
        Boolean(problemaCardiaco),
        Boolean(mareosDesmayos),
        Boolean(cirugiaReciente),
        Boolean(hipertension),
        Boolean(problemaArticular),
        grupoSanguineo || null,
        alergias || null,
        condicionesMedicas || null,
        medicamentos || null,
        contactoEmergenciaNombre,
        contactoEmergenciaTelefono,
        contactoEmergenciaParentesco || null,
        estadoAptitud,
        observaciones || null,
      ]
    );
    return aRespuesta(fila);
  },

  async eliminar(socioId) {
    await db.consultar('DELETE FROM fichas_medicas WHERE socio_id = ?', [socioId]);
  },
};

module.exports = FichaMedicaModel;
