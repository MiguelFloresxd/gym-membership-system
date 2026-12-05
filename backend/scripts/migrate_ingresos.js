require('dotenv').config();
const db = require('../db');

async function main() {
  await db.consultar(`
    CREATE TABLE IF NOT EXISTS ingresos (
      id               INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      socio_id         INTEGER     NOT NULL REFERENCES socios(id),
      membresia_id     INTEGER     REFERENCES membresias(id),
      resultado        VARCHAR(10) NOT NULL CHECK (resultado IN ('permitido', 'denegado')),
      estado_membresia VARCHAR(12)                     CHECK (estado_membresia IN ('vigente', 'por-vencer', 'vencida', 'congelada')),
      motivo           VARCHAR(20)
                       CHECK (motivo IN ('sin-membresia', 'vencida', 'congelada', 'fuera-de-horario')),
      usuario_id       INTEGER     NOT NULL REFERENCES usuarios(id),
      momento          TIMESTAMP   NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
    );

    CREATE INDEX IF NOT EXISTS ingresos_socio_momento ON ingresos (socio_id, momento DESC);
  `);

  const count = await db.unaFila('SELECT COUNT(*) AS total FROM ingresos');
  if (Number(count.total) === 0) {
    await db.consultar(`
      INSERT INTO ingresos (socio_id, membresia_id, resultado, estado_membresia, motivo, usuario_id, momento) VALUES
        (1, 2, 'permitido', 'vigente',   NULL,        1, (now() AT TIME ZONE 'utc') - INTERVAL '10 minutes'),
        (3, 4, 'denegado',  'congelada', 'congelada', 1, (now() AT TIME ZONE 'utc') - INTERVAL '1 day');
    `);
    console.log('Seeded ingresos table');
  }

  console.log('ingresos table ready in PostgreSQL');
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
