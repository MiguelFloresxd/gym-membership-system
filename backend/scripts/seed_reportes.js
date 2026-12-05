require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const path = require('path');
const db = require('../db');

async function main() {
  console.log('Connecting to database...');
  await db.inicializar();
  console.log('Connected. Reading gymfit360-postgres.sql...');
  const sql = fs.readFileSync(path.join(__dirname, '../db/gymfit360-postgres.sql'), 'utf-8');

  // Strip line comments that might interfere or run in pool
  // But postgres client can execute multi-statement SQL strings directly with pool.query(sql)
  const pool = require('../db/postgres');
  // pool has pool object
  console.log('Executing SQL script...');
  await pool.consultar(sql);
  console.log('SQL executed successfully!');

  const counts = await pool.consultar(`
    SELECT 'usuarios' AS tabla, COUNT(*) AS filas FROM usuarios
    UNION ALL SELECT 'tipos_membresia', COUNT(*) FROM tipos_membresia
    UNION ALL SELECT 'socios', COUNT(*) FROM socios
    UNION ALL SELECT 'membresias', COUNT(*) FROM membresias
    UNION ALL SELECT 'pagos', COUNT(*) FROM pagos
    UNION ALL SELECT 'fichas_medicas', COUNT(*) FROM fichas_medicas
    UNION ALL SELECT 'ingresos', COUNT(*) FROM ingresos;
  `);
  console.table(counts);
  process.exit(0);
}

main().catch((err) => {
  console.error('Error seeding database:', err.message);
  process.exit(1);
});
