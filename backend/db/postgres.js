const { Pool, types } = require('pg');
// Por defecto pg convierte una columna DATE en un objeto Date a la
// medianoche LOCAL. Al pasarlo a texto en UTC (toISOString) la fecha se
// corre: en Perú (UTC-5) el 12 de octubre sale como "2026-10-12T05:00",
// y en un país al este de Greenwich saldría el día 11. Una fecha sin hora
// no necesita zona horaria, así que se pide tal cual viene: "2026-10-12".
// 1082 es el código interno con que PostgreSQL identifica al tipo DATE.
const TIPO_DATE = 1082;
types.setTypeParser(TIPO_DATE, (texto) => texto);

// Mismo problema con TIMESTAMP (fecha y hora SIN zona). Las columnas
// creado_en y momento guardan la hora en UTC, pero pg las lee como si
// fueran hora LOCAL de la PC: en Perú, al pasarlas a texto, aparecían 5
// horas adelantadas. Se piden también como texto, tal cual están guardadas.
// 1114 es el código de TIMESTAMP.
const TIPO_TIMESTAMP = 1114;
types.setTypeParser(TIPO_TIMESTAMP, (texto) => texto);
 
// Un Pool mantiene varias conexiones abiertas y las presta según hagan
// falta. Abrir una conexión por petición sería lento: conectarse a
// PostgreSQL cuesta bastante más que leer un archivo local.
const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT || 5432),
  database: process.env.PGDATABASE || 'gymfit360',
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD,
});
 
// Diferencias de dialecto respecto a SQLite.
const AHORA = "(now() AT TIME ZONE 'utc')";
const CONTIENE = 'ILIKE'; // LIKE de PostgreSQL SÍ distingue mayúsculas
 
/**
 * Los modelos escriben los marcadores con "?", como en SQLite.
 * PostgreSQL los numera: $1, $2, $3. Esta función hace la traducción,
 * que es la única diferencia de sintaxis que no se puede evitar.
 */
function numerarMarcadores(sql) {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
}
 
/** pg es ASÍNCRONO: la consulta viaja por red, así que devuelve una promesa. */
async function consultar(sql, parametros = []) {
  const resultado = await pool.query(numerarMarcadores(sql), parametros);
  return resultado.rows;
}
 
/**
 * Las tablas de PostgreSQL NO se crean desde aquí: se crean pegando
 * db/gymfit360-postgres.sql en pgAdmin. Lo único que se hace al arrancar
 * es comprobar que la conexión funciona y que las tablas existen, para
 * fallar con un mensaje claro en vez de en la primera petición.
 */
async function inicializar() {
  const esperadas = ['usuarios', 'tipos_membresia', 'socios', 'membresias', 'pagos', 'ingresos', 'fichas_medicas', 'configuracion', 'rostros_socio', 'fotos_socio', 'sesiones_ejercicio', 'series_ejercicio'];
 
  const filas = await consultar(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = ANY(?)`,
    [esperadas]
  );
 
  const encontradas = filas.map((fila) => fila.table_name);
  const faltantes = esperadas.filter((tabla) => !encontradas.includes(tabla));
 
  if (faltantes.length > 0) {
    throw new Error(
      `Faltan tablas en PostgreSQL: ${faltantes.join(', ')}. ` +
        'Ejecuta db/gymfit360-postgres.sql en pgAdmin antes de arrancar el servidor.'
    );
  }
 
  console.log(`🗄️  Motor de base de datos: PostgreSQL (${process.env.PGDATABASE || 'gymfit360'})`);
}
 
async function cerrar() {
  await pool.end();
}
 
module.exports = { consultar, inicializar, cerrar, AHORA, CONTIENE };
