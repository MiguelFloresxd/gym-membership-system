require('dotenv').config();
const db = require('../db');

async function main() {
  // Agregar columnas booleanas del cuestionario clínico PAR-Q si no existen
  const columnas = [
    'dolor_pecho BOOLEAN NOT NULL DEFAULT FALSE',
    'problema_cardiaco BOOLEAN NOT NULL DEFAULT FALSE',
    'mareos_desmayos BOOLEAN NOT NULL DEFAULT FALSE',
    'cirugia_reciente BOOLEAN NOT NULL DEFAULT FALSE',
    'hipertension BOOLEAN NOT NULL DEFAULT FALSE',
    'problema_articular BOOLEAN NOT NULL DEFAULT FALSE',
  ];

  for (const col of columnas) {
    await db.consultar(`ALTER TABLE fichas_medicas ADD COLUMN IF NOT EXISTS ${col};`);
  }

  // Actualizar datos de ejemplo de Carlos para que reflejen su condición (hipertensión)
  await db.consultar(`
    UPDATE fichas_medicas
    SET hipertension = TRUE, estado_aptitud = 'con_restricciones'
    WHERE socio_id = 2;
  `);

  console.log('Columnas de cuestionario clínico agregadas a fichas_medicas');
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
