const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');
const { hoy, sumarDias, calcularFin } = require('../utils/fechas');


const rutaArchivo = path.join(__dirname, '..', 'gimnasio.db');
const db = new Database(rutaArchivo);
 
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
 
// Diferencias de dialecto que los modelos consultan en lugar de escribirlas.
const AHORA = "datetime('now')";
const CONTIENE = 'LIKE'; // en SQLite, LIKE ya ignora mayúsculas y minúsculas
 
/**
 * better-sqlite3 es SÍNCRONO: devuelve las filas en el acto. Aun así la
 * función se declara async para que los modelos puedan hacer await sin
 * importar el motor que haya detrás.
 */
async function consultar(sql, parametros = []) {
  // SQLite no tiene tipo booleano: true/false se guardan y comparan como 1/0.
  const valores = parametros.map((valor) => (typeof valor === 'boolean' ? (valor ? 1 : 0) : valor));
 
  const sentencia = db.prepare(sql);
  // .all() solo funciona en sentencias que devuelven filas. Un INSERT sin
  // RETURNING no devuelve ninguna, y para esos se usa .run().
  return sentencia.reader ? sentencia.all(valores) : (sentencia.run(valores), []);
}
 
async function inicializar() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      rol TEXT NOT NULL DEFAULT 'cliente' CHECK (rol IN ('admin', 'cliente')),
      creado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );
 
    CREATE TABLE IF NOT EXISTS tipos_membresia (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL UNIQUE,
      precio_base REAL NOT NULL CHECK (precio_base >= 0),
      meses INTEGER NOT NULL CHECK (meses >= 1),
      horario_inicio TEXT,
      horario_fin TEXT,
      activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
      creado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );
 
    CREATE TABLE IF NOT EXISTS socios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dni TEXT NOT NULL UNIQUE,
      nombre TEXT NOT NULL,
      paterno TEXT NOT NULL,
      materno TEXT,
      telefono TEXT,
      observaciones TEXT,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      eliminado_en TEXT
    );
    -- Las fechas se guardan como texto 'YYYY-MM-DD': SQLite no tiene tipo
    -- DATE, y en ese formato comparar textos equivale a comparar fechas.
    CREATE TABLE IF NOT EXISTS membresias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      socio_id INTEGER NOT NULL REFERENCES socios(id),
      tipo_membresia_id INTEGER NOT NULL REFERENCES tipos_membresia(id),
      precio_acordado REAL NOT NULL CHECK (precio_acordado >= 0),
      fecha_inicio TEXT NOT NULL,
      fecha_fin TEXT NOT NULL,
      congelada_desde TEXT,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (fecha_fin >= fecha_inicio)
    );

    -- Estacion de ejercicio (simplificadas: el curso sigue con PostgreSQL).
    CREATE TABLE IF NOT EXISTS sesiones_ejercicio (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      socio_id INTEGER NOT NULL REFERENCES socios(id) ON DELETE CASCADE,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
      segundos INTEGER NOT NULL CHECK (segundos > 0),
      creado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS series_ejercicio (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sesion_id INTEGER NOT NULL REFERENCES sesiones_ejercicio(id) ON DELETE CASCADE,
      orden INTEGER NOT NULL CHECK (orden >= 1),
      ejercicio TEXT NOT NULL CHECK (ejercicio IN ('sentadilla', 'curl', 'press', 'jumping')),
      repeticiones INTEGER NOT NULL CHECK (repeticiones BETWEEN 1 AND 500),
      correctas INTEGER NOT NULL CHECK (correctas BETWEEN 0 AND repeticiones),
      segundos INTEGER NOT NULL CHECK (segundos > 0),
      UNIQUE (sesion_id, orden)
    );


  `);
 
  sembrarAdministrador();
  sembrarTiposMembresia();
  sembrarSocios();
  sembrarMembresias();

  console.log(`🗄️  Motor de base de datos: SQLite (${rutaArchivo})`);
}
 
function sembrarAdministrador() {
  const existe = db.prepare('SELECT id FROM usuarios WHERE email = ?').get('admin@gymfit.com');
  if (existe) return;
 
  const hash = bcrypt.hashSync('Admin123!', 10);
  db.prepare('INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES (?, ?, ?, ?)')
    .run('Administrador', 'admin@gymfit.com', hash, 'admin');
  console.log('👤 Usuario admin de prueba creado: admin@gymfit.com / Admin123!');
}
 
function sembrarTiposMembresia() {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM tipos_membresia').get();
  if (total > 0) return;
 
  const insertar = db.prepare(`
    INSERT INTO tipos_membresia (nombre, precio_base, meses, horario_inicio, horario_fin)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertar.run('Básico', 80, 1, '06:00', '14:00');
  insertar.run('Premium', 120, 1, null, null);
  insertar.run('VIP', 180, 1, null, null);
  console.log('📋 Tipos de membresía de ejemplo creados');
}
 
function sembrarSocios() {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM socios').get();
  if (total > 0) return;
 
  const insertar = db.prepare(`
    INSERT INTO socios (dni, nombre, paterno, materno, telefono)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertar.run('45871236', 'Lucía', 'Mamani', 'Quispe', '952111222');
  insertar.run('70214589', 'Carlos', 'Flores', 'Ticona', null);
  insertar.run('42365478', 'Ana', 'Condori', null, '953444555');
  console.log('🧍 Socios de ejemplo creados');
}

// Una membresía por estado, con fechas RELATIVAS a hoy: así el ejemplo
// sirve cualquier día que se arranque el servidor.
function sembrarMembresias() {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM membresias').get();
  if (total > 0) return;
  const idSocio = (dni) => db.prepare('SELECT id FROM socios WHERE dni = ?').get(dni)?.id;
  const lucia = idSocio('45871236');
  const carlos = idSocio('70214589');
  const ana = idSocio('42365478');
  if (!lucia || !carlos || !ana) return;
  const insertar = db.prepare(`INSERT INTO membresias (socio_id, tipo_membresia_id, precio_acordado, fecha_inicio, fecha_fin, congelada_desde) VALUES (?, ?, ?, ?, ?, ?)`);
  const desde = (dias) => sumarDias(hoy(), -dias); // hace N días
  // Planes sembrados: 1 = Básico (80), 2 = Premium (120), 3 = VIP (180); todos de 1 mes.
  insertar.run(lucia, 1, 80, desde(70), calcularFin(desde(70), 1), null); // vencida (historial)
  insertar.run(lucia, 2, 120, desde(10), calcularFin(desde(10), 1), null); // vigente
  insertar.run(carlos, 1, 75, desde(27), calcularFin(desde(27), 1), null); // por vencer, con descuento
  insertar.run(ana, 3, 180, desde(20), calcularFin(desde(20), 1), desde(4)); // congelada hace 4 días
  console.log('🎫 Membresías de ejemplo creadas');
}


 
async function cerrar() {
  db.close();
}
 
module.exports = { consultar, inicializar, cerrar, AHORA, CONTIENE };
