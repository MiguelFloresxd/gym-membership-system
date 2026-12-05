require('dotenv').config();
const db = require('../db');

async function run() {
  await db.inicializar();
  await db.consultar(`
    CREATE TABLE IF NOT EXISTS configuracion (
      id              INTEGER      PRIMARY KEY CHECK (id = 1),
      nombre_gimnasio VARCHAR(150) NOT NULL,
      domicilio       VARCHAR(250),
      telefono        VARCHAR(30),
      ruc             VARCHAR(11),
      dias_aviso      INTEGER      NOT NULL DEFAULT 5  CHECK (dias_aviso BETWEEN 0 AND 60),
      minutos_espera  INTEGER      NOT NULL DEFAULT 30 CHECK (minutos_espera BETWEEN 0 AND 240),
      actualizado_en  TIMESTAMP,
      actualizado_por INTEGER      REFERENCES usuarios(id)
    )
  `);
  await db.consultar(`
    INSERT INTO configuracion (id, nombre_gimnasio, domicilio, telefono, ruc, dias_aviso, minutos_espera)
    VALUES (1, 'GymFit360', 'Jr. Ayacucho 520, Moquegua', '053 461234', '20567890121', 5, 30)
    ON CONFLICT (id) DO NOTHING
  `);
  const row = await db.unaFila('SELECT * FROM configuracion WHERE id = 1');
  console.log('Configuracion row in DB:', row);
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
