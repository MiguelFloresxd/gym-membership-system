require('dotenv').config();
const db = require('../db');

async function main() {
  await db.consultar(`
    CREATE TABLE IF NOT EXISTS fichas_medicas (
      id                           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      socio_id                     INTEGER       NOT NULL UNIQUE REFERENCES socios(id) ON DELETE CASCADE,
      grupo_sanguineo              VARCHAR(10)   CHECK (grupo_sanguineo IS NULL OR grupo_sanguineo IN ('O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'desconocido')),
      alergias                     VARCHAR(250),
      condiciones_medicas          VARCHAR(500),
      medicamentos                 VARCHAR(250),
      contacto_emergencia_nombre   VARCHAR(100)  NOT NULL,
      contacto_emergencia_telefono VARCHAR(30)   NOT NULL,
      contacto_emergencia_parentesco VARCHAR(50),
      estado_aptitud               VARCHAR(30)   NOT NULL DEFAULT 'apto'
                                   CHECK (estado_aptitud IN ('apto', 'requiere_evaluacion', 'con_restricciones')),
      observaciones                VARCHAR(500),
      actualizado_en               TIMESTAMP     NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
      creado_en                    TIMESTAMP     NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
    );
  `);

  const count = await db.unaFila('SELECT COUNT(*) AS total FROM fichas_medicas');
  if (Number(count.total) === 0) {
    await db.consultar(`
      INSERT INTO fichas_medicas (
        socio_id, grupo_sanguineo, alergias, condiciones_medicas, medicamentos,
        contacto_emergencia_nombre, contacto_emergencia_telefono, contacto_emergencia_parentesco,
        estado_aptitud, observaciones
      ) VALUES
        (1, 'O+', 'Ninguna conocida', NULL, NULL, 'Jorge Mamani Quispe', '952333444', 'Hermano', 'apto', 'Apta para todo tipo de entrenamiento.'),
        (2, 'A+', 'Penicilina', 'Hipertensión arterial leve en control', 'Enalapril 10mg', 'Rosa Paredes', '952777888', 'Cónyuge', 'con_restricciones', 'Evitar esfuerzos anaeróbicos máximos sin pausas de hidratación.'),
        (3, 'O-', 'Polen', NULL, NULL, 'Carmen Condori', '953999111', 'Madre', 'apto', 'Sin observaciones médicas relevantes.');
    `);
    console.log('Seeded fichas_medicas in PostgreSQL');
  } else {
    console.log('fichas_medicas already has data');
  }

  console.log('fichas_medicas ready in PostgreSQL');
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
