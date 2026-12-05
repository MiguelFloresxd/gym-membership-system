-- =====================================================================
--  GymFit360 - Esquema y datos de ejemplo para PostgreSQL
--  Curso: Aplicaciones Web II (IS-624) - UNAM
--
--  Ejecutar en pgAdmin, conectado a la base de datos gymfit360.
--  Si la base todavia no existe, crearla primero:
--      CREATE DATABASE gymfit360;
-- =====================================================================

-- El orden importa: configuracion e ingresos apuntan a usuarios;
-- fichas_medicas y pagos apuntan a socios y membresias. Se borra primero
-- la tabla que apunta a las demas; al reves, PostgreSQL se niega a borrar
-- una tabla que otra referencia.
DROP TABLE IF EXISTS series_ejercicio;
DROP TABLE IF EXISTS sesiones_ejercicio;
DROP TABLE IF EXISTS fotos_socio;
DROP TABLE IF EXISTS rostros_socio;
DROP TABLE IF EXISTS configuracion;
DROP TABLE IF EXISTS ingresos;
DROP TABLE IF EXISTS fichas_medicas;
DROP TABLE IF EXISTS pagos;
DROP TABLE IF EXISTS membresias;
DROP TABLE IF EXISTS socios;
DROP TABLE IF EXISTS tipos_membresia;
DROP TABLE IF EXISTS usuarios;

-- ---------------------------------------------------------------------
--  usuarios: quienes entran al sistema (personal del gimnasio)
-- ---------------------------------------------------------------------
CREATE TABLE usuarios (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre        VARCHAR(80)  NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  -- Dos roles. admin: todo el sistema, incluidos planes, precios, reportes
  -- y usuarios. recepcion: el trabajo del mostrador (socios, membresias,
  -- pagos y abrir el kiosco).
  rol           VARCHAR(10)  NOT NULL DEFAULT 'recepcion'
                CHECK (rol IN ('admin', 'recepcion')),
  -- Un usuario no se borra: se DESACTIVA. Sus ventas e ingresos siguen
  -- apuntando a el, y un desactivado no puede iniciar sesion.
  activo        BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en     TIMESTAMP    NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

-- ---------------------------------------------------------------------
--  configuracion: los datos del gimnasio y las reglas que el sistema usa
--  al decidir (dias de aviso, minutos de espera). Es UNA sola fila: el
--  CHECK (id = 1) impide que aparezca una segunda y que alguien tenga que
--  preguntarse "cual de las dos vale".
-- ---------------------------------------------------------------------
CREATE TABLE configuracion (
  id              INTEGER      PRIMARY KEY CHECK (id = 1),
  nombre_gimnasio VARCHAR(150) NOT NULL,
  domicilio       VARCHAR(250),
  telefono        VARCHAR(30),
  ruc             VARCHAR(11),
  -- Una membresia pasa a "por vencer" cuando le quedan estos dias o menos.
  dias_aviso      INTEGER      NOT NULL DEFAULT 5  CHECK (dias_aviso BETWEEN 0 AND 60),
  -- Un socio que ya entro no vuelve a registrarse durante estos minutos.
  minutos_espera  INTEGER      NOT NULL DEFAULT 30 CHECK (minutos_espera BETWEEN 0 AND 240),
  -- Parecido minimo (coseno) para decir que dos caras son la misma persona.
  -- 0.363 es el valor de los autores de SFace y el del sistema original.
  umbral_rostro   NUMERIC(4,3) NOT NULL DEFAULT 0.363 CHECK (umbral_rostro BETWEEN 0.2 AND 0.8),
  actualizado_en  TIMESTAMP,
  actualizado_por INTEGER      REFERENCES usuarios(id)
);

-- ---------------------------------------------------------------------
--  tipos_membresia: el catalogo de planes
--  Sin columna de borrado: un plan que ya no se vende se DESACTIVA.
-- ---------------------------------------------------------------------
CREATE TABLE tipos_membresia (
  id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre         VARCHAR(80)   NOT NULL UNIQUE,
  precio_base    NUMERIC(10,2) NOT NULL CHECK (precio_base >= 0),
  meses          INTEGER       NOT NULL CHECK (meses >= 1),
  horario_inicio TIME,
  horario_fin    TIME,
  activo         BOOLEAN       NOT NULL DEFAULT TRUE,
  creado_en      TIMESTAMP     NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

-- ---------------------------------------------------------------------
--  socios: las personas inscritas
--  eliminado_en distinto de NULL significa "en la papelera".
-- ---------------------------------------------------------------------
CREATE TABLE socios (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dni           VARCHAR(20) NOT NULL UNIQUE,
  nombre        VARCHAR(60) NOT NULL,
  paterno       VARCHAR(60) NOT NULL,
  materno       VARCHAR(60),
  telefono      VARCHAR(30),
  observaciones VARCHAR(500),
  creado_en     TIMESTAMP   NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  eliminado_en  TIMESTAMP
);

-- ---------------------------------------------------------------------
--  rostros_socio: las muestras faciales de cada socio. Cada fila es un
--  VECTOR de 128 numeros que describe una cara (lo calcula el modelo SFace
--  en el navegador). Un socio registrado tiene 5 filas: cinco instantes
--  distintos, para tolerar cambios de pose y de luz.
--  ON DELETE CASCADE: un vector facial no vale nada sin su socio; si algun
--  dia se borra el socio de verdad, sus muestras se van con el.
-- ---------------------------------------------------------------------
CREATE TABLE rostros_socio (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  socio_id   INTEGER   NOT NULL REFERENCES socios(id) ON DELETE CASCADE,
  vector     REAL[]    NOT NULL CHECK (array_length(vector, 1) = 128),
  creado_por INTEGER   NOT NULL REFERENCES usuarios(id),
  creado_en  TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);
CREATE INDEX rostros_socio_socio ON rostros_socio (socio_id);

-- ---------------------------------------------------------------------
--  fotos_socio: la foto de la ficha, el recorte de la cara de 112x112 en
--  JPEG (unos 5 KB). Tabla aparte y no una columna de socios: asi el
--  listado de socios (SELECT *) no arrastra una imagen por fila.
-- ---------------------------------------------------------------------
CREATE TABLE fotos_socio (
  socio_id       INTEGER   PRIMARY KEY REFERENCES socios(id) ON DELETE CASCADE,
  imagen         BYTEA     NOT NULL,
  actualizado_en TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

-- ---------------------------------------------------------------------
--  sesiones_ejercicio: una visita del socio a la estacion de ejercicio.
--  Se guarda al terminar, con todas sus series de una vez.
--  usuario_id: quien abrio la estacion (como en ingresos con el kiosco).
-- ---------------------------------------------------------------------
CREATE TABLE sesiones_ejercicio (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  socio_id   INTEGER   NOT NULL REFERENCES socios(id) ON DELETE CASCADE,
  usuario_id INTEGER   NOT NULL REFERENCES usuarios(id),
  segundos   INTEGER   NOT NULL CHECK (segundos > 0),
  creado_en  TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);
CREATE INDEX sesiones_ejercicio_socio ON sesiones_ejercicio (socio_id, creado_en DESC);

-- ---------------------------------------------------------------------
--  series_ejercicio: cada serie de la sesion. «correctas» son las
--  repeticiones sin avisos de tecnica; nunca mas que las repeticiones.
-- ---------------------------------------------------------------------
CREATE TABLE series_ejercicio (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sesion_id    INTEGER     NOT NULL REFERENCES sesiones_ejercicio(id) ON DELETE CASCADE,
  orden        SMALLINT    NOT NULL CHECK (orden >= 1),
  ejercicio    VARCHAR(12) NOT NULL CHECK (ejercicio IN ('sentadilla', 'curl', 'press', 'jumping')),
  repeticiones INTEGER     NOT NULL CHECK (repeticiones BETWEEN 1 AND 500),
  correctas    INTEGER     NOT NULL CHECK (correctas BETWEEN 0 AND repeticiones),
  segundos     INTEGER     NOT NULL CHECK (segundos > 0),
  UNIQUE (sesion_id, orden)
);

-- ---------------------------------------------------------------------
--  membresias: un plan vendido a un socio, con sus propias fechas y precio
--  El ESTADO (vigente, por vencer, vencida, congelada) no es una columna:
--  lo calcula el backend con la fecha de hoy.
--  congelada_desde distinto de NULL significa "congelada".
-- ---------------------------------------------------------------------
CREATE TABLE membresias (
  id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  socio_id          INTEGER       NOT NULL REFERENCES socios(id),
  tipo_membresia_id INTEGER       NOT NULL REFERENCES tipos_membresia(id),
  precio_acordado   NUMERIC(10,2) NOT NULL CHECK (precio_acordado >= 0),
  fecha_inicio      DATE          NOT NULL,
  fecha_fin         DATE          NOT NULL,
  congelada_desde   DATE,
  -- Quien la vendio: el usuario con sesion iniciada al contratar. Con esto
  -- sale el reporte de ventas por usuario.
  usuario_id        INTEGER       NOT NULL REFERENCES usuarios(id),
  creado_en         TIMESTAMP     NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  CHECK (fecha_fin >= fecha_inicio)
);

-- ---------------------------------------------------------------------
--  pagos: abonos a una membresia. Una membresia puede pagarse en partes.
--  El SALDO no es una columna: es precio_acordado menos la suma de pagos.
--  Sin columna de borrado: un pago equivocado se borra de verdad (DELETE).
-- ---------------------------------------------------------------------
CREATE TABLE pagos (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  membresia_id  INTEGER       NOT NULL REFERENCES membresias(id),
  monto         NUMERIC(10,2) NOT NULL CHECK (monto > 0),
  metodo        VARCHAR(20)   NOT NULL DEFAULT 'efectivo'
                CHECK (metodo IN ('efectivo', 'yape', 'tarjeta', 'transferencia')),
  fecha_pago    DATE          NOT NULL DEFAULT CURRENT_DATE,
  creado_en     TIMESTAMP     NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

-- ---------------------------------------------------------------------
--  ingresos: cada intento de entrar al gimnasio por el check-in.
--  Se guardan tambien los DENEGADOS: asi se puede saber cuanta gente se fue
--  sin entrar porque tenia la membresia vencida.
--  estado_membresia es una COPIA del estado en ese momento: la membresia
--  puede renovarse o descongelarse despues, y el historial tiene que seguir
--  diciendo que se evaluo cuando la persona estaba en la puerta.
-- ---------------------------------------------------------------------
CREATE TABLE ingresos (
  id               INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  socio_id         INTEGER     NOT NULL REFERENCES socios(id),
  membresia_id     INTEGER     REFERENCES membresias(id),  -- NULL: nunca contrato una
  resultado        VARCHAR(10) NOT NULL CHECK (resultado IN ('permitido', 'denegado')),
  estado_membresia VARCHAR(12)                     CHECK (estado_membresia IN ('vigente', 'por-vencer', 'vencida', 'congelada')),
  motivo           VARCHAR(20)                             -- NULL cuando se permitio
                   CHECK (motivo IN ('sin-membresia', 'vencida', 'congelada', 'fuera-de-horario')),
  usuario_id       INTEGER     NOT NULL REFERENCES usuarios(id), -- quien abrio el kiosco
  momento          TIMESTAMP   NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

-- Esta tabla crece sin techo (cada socio, cada dia). El check-in pregunta
-- siempre lo mismo: "los ingresos de este socio, del mas reciente al mas
-- viejo". Un indice con ese orden evita leer la tabla entera cada vez.
CREATE INDEX ingresos_socio_momento ON ingresos (socio_id, momento DESC);

-- ---------------------------------------------------------------------
--  fichas_medicas: salud, aptitud física y contacto de emergencia
--  El estado_aptitud se calcula según las respuestas del cuestionario clínico.
-- ---------------------------------------------------------------------
CREATE TABLE fichas_medicas (
  id                           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  socio_id                     INTEGER       NOT NULL UNIQUE REFERENCES socios(id) ON DELETE CASCADE,
  -- Preguntas clínicas de descarte (Cuestionario PAR-Q):
  dolor_pecho                  BOOLEAN       NOT NULL DEFAULT FALSE,
  problema_cardiaco            BOOLEAN       NOT NULL DEFAULT FALSE,
  mareos_desmayos              BOOLEAN       NOT NULL DEFAULT FALSE,
  cirugia_reciente             BOOLEAN       NOT NULL DEFAULT FALSE,
  hipertension                 BOOLEAN       NOT NULL DEFAULT FALSE,
  problema_articular           BOOLEAN       NOT NULL DEFAULT FALSE,
  -- Datos clínicos generales:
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

-- =====================================================================
--  Datos de ejemplo (los mismos que siembra la version de SQLite)
-- =====================================================================

-- Contrasenas: admin@gymfit.com -> Admin123!   las de recepcion -> Recepcion123!
-- Pedro esta desactivado: existe (vendio membresias antes) pero ya no entra.
INSERT INTO usuarios (nombre, email, password_hash, rol, activo) VALUES
  ('Administrador', 'admin@gymfit.com',     '$2b$10$E7q0JeaVKDgx9sh5yo59aeenAJRK/cVQv2S/IL9hJJWNrH1.8TmwG', 'admin', TRUE),       -- 1
  ('Maria Quispe', 'maria@gymfit.com',     '$2b$10$xzV5H8M9bj.woefkKCsxRuuj7gIBNAlIDmmzYf7mBZ4PevTEjnKLO', 'recepcion', TRUE),   -- 2
  ('Pedro Mamani', 'pedro@gymfit.com',     '$2b$10$WUukvGj2DAJtSd6GaaTe7OFTFb9jA/qnwwKwD1zgYaw.tq1F8LhzC', 'recepcion', FALSE);  -- 3

-- La unica fila de configuracion. El RUC es de ejemplo, pero pasa la
-- validacion de SUNAT (digito verificador correcto).
INSERT INTO configuracion (id, nombre_gimnasio, domicilio, telefono, ruc, dias_aviso, minutos_espera) VALUES
  (1, 'GymFit360', 'Jr. Ayacucho 520, Moquegua', '053 461234', '20567890121', 5, 30);

INSERT INTO tipos_membresia (nombre, precio_base, meses, horario_inicio, horario_fin) VALUES
  ('Básico',  80,  1, '06:00', '14:00'),
  ('Premium', 120, 1, NULL,    NULL),
  ('VIP',     180, 1, NULL,    NULL);

INSERT INTO socios (dni, nombre, paterno, materno, telefono) VALUES
  ('45871236', 'Lucía',  'Mamani', 'Quispe', '952111222'),
  ('70214589', 'Carlos', 'Flores', 'Ticona', NULL),
  ('42365478', 'Ana',    'Condori', NULL,    '953444555');

-- Una membresia por estado, con fechas relativas a hoy (CURRENT_DATE).
-- Fin = inicio + 1 mes - 1 dia, la misma regla que usa el backend.
-- Socios: 1 = Lucia, 2 = Carlos, 3 = Ana. Planes: 1 = Basico, 2 = Premium, 3 = VIP.
-- usuario_id = quien la vendio. creado_en = el dia que empezo, a media manana
-- (hora local de la PC, guardada en UTC), para que el reporte de ventas tenga
-- fechas creibles.
INSERT INTO membresias (socio_id, tipo_membresia_id, precio_acordado, fecha_inicio, fecha_fin, congelada_desde, usuario_id, creado_en)
SELECT socio_id, plan, precio, inicio, (inicio + INTERVAL '1 month' - INTERVAL '1 day')::date, congelada, usuario,
       ((inicio + TIME '10:30')::timestamptz) AT TIME ZONE 'utc'
FROM (VALUES
        (1, 1,  80, CURRENT_DATE - 70, NULL::date,       3),   -- la vendio Pedro, hoy desactivado
        (1, 2, 120, CURRENT_DATE - 10, NULL,             2),
        (2, 1,  75, CURRENT_DATE - 27, NULL,             2),
        (3, 3, 180, CURRENT_DATE - 20, CURRENT_DATE - 4, 1)
     ) AS d(socio_id, plan, precio, inicio, congelada, usuario);

-- Pagos de ejemplo.
INSERT INTO pagos (membresia_id, monto, metodo, fecha_pago) VALUES
  (1, 80, 'efectivo', CURRENT_DATE - 70),
  (2, 50, 'yape',     CURRENT_DATE - 10),
  (2, 70, 'efectivo', CURRENT_DATE - 3),
  (3, 40, 'efectivo', CURRENT_DATE - 27);

-- Ingresos de ejemplo. Lucia entro hace 10 minutos: si vuelve a marcar
-- ahora, el check-in responde "YA MARCASTE" sin duplicar la fila.
-- Ana intento entrar ayer con la membresia congelada.
INSERT INTO ingresos (socio_id, membresia_id, resultado, estado_membresia, motivo, usuario_id, momento) VALUES
  (1, 2, 'permitido', 'vigente',   NULL,        1, (now() AT TIME ZONE 'utc') - INTERVAL '10 minutes'),
  (3, 4, 'denegado',  'congelada', 'congelada', 1, (now() AT TIME ZONE 'utc') - INTERVAL '1 day');

-- Fichas médicas de ejemplo para los 3 socios
INSERT INTO fichas_medicas (
  socio_id, dolor_pecho, problema_cardiaco, mareos_desmayos, cirugia_reciente, hipertension, problema_articular,
  grupo_sanguineo, alergias, condiciones_medicas, medicamentos,
  contacto_emergencia_nombre, contacto_emergencia_telefono, contacto_emergencia_parentesco,
  estado_aptitud, observaciones
) VALUES
  (1, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, 'O+', 'Ninguna conocida', NULL, NULL, 'Jorge Mamani Quispe', '952333444', 'Hermano', 'apto', 'Apta para todo tipo de entrenamiento.'),
  (2, FALSE, FALSE, FALSE, FALSE, TRUE, FALSE, 'A+', 'Penicilina', 'Hipertensión arterial leve en control', 'Enalapril 10mg', 'Rosa Paredes', '952777888', 'Cónyuge', 'con_restricciones', 'Evitar esfuerzos anaeróbicos máximos sin pausas de hidratación.'),
  (3, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, 'O-', 'Polen', NULL, NULL, 'Carmen Condori', '953999111', 'Madre', 'apto', 'Sin observaciones médicas relevantes.');

-- =====================================================================
--  Datos de ejemplo para los REPORTES (Semana 9 v2)
--  Con 3 socios y 4 pagos los graficos saldrian casi vacios. Se agregan
--  8 socios con varios meses de historia. Todo es relativo a hoy, asi que
--  el script sirve el dia que se corra.
-- =====================================================================

INSERT INTO socios (dni, nombre, paterno, materno, telefono) VALUES
  ('47125836', 'Jorge',    'Huanca', 'Apaza',  '951200301'),   --  4
  ('48236914', 'Rosa',     'Choque', 'Mamani', NULL),          --  5
  ('45369127', 'Miguel',   'Vargas', 'Coaquira', '951200303'), --  6
  ('46987412', 'Patricia', 'Ccama',  'Flores', NULL),          --  7
  ('47851236', 'Luis',     'Ramos',  'Quispe', '951200305'),   --  8
  ('43698521', 'Elena',    'Cutipa', NULL,     NULL),          --  9
  ('44521789', 'Raul',     'Pari',   'Chambi', '951200307'),   -- 10
  ('41236985', 'Sofia',    'Laura',  'Ticona', NULL);          -- 11 (nunca contrato)

-- Historia de membresias: cada socio renueva el mismo plan todos los meses.
--   dias       = hace cuantos dias empezo la membresia ACTUAL
--   antiguedad = cuantos meses ANTERIORES tiene
-- generate_series(antiguedad, 0, -1) produce k = antiguedad ... 1, 0: una
-- fila por mes, de la mas antigua (k mayor) a la actual (k = 0).
-- Estado de la actual: dias 5, 12, 2, 15 -> vigente; 26 -> por vencer;
-- 40 y 38 -> vencida.
-- Vendedor: en los meses mas viejos, Pedro (3), que despues fue desactivado;
-- en los recientes se reparten Maria (2) y el administrador (1).
INSERT INTO membresias (socio_id, tipo_membresia_id, precio_acordado, fecha_inicio, fecha_fin, usuario_id, creado_en)
SELECT a.socio_id,
       a.plan,
       t.precio_base,
       (CURRENT_DATE - a.dias - make_interval(months => k))::date,
       (CURRENT_DATE - a.dias - make_interval(months => k) + INTERVAL '1 month' - INTERVAL '1 day')::date,
       CASE WHEN k >= 2 THEN 3 WHEN (a.socio_id + k) % 3 = 0 THEN 1 ELSE 2 END,
       (((CURRENT_DATE - a.dias - make_interval(months => k))::date + make_interval(hours => 8 + a.socio_id))::timestamptz) AT TIME ZONE 'utc'
FROM (VALUES
        --  socio, plan, dias, antiguedad
        (4,  2,  5, 5),
        (5,  1, 12, 4),
        (6,  3, 26, 5),
        (7,  2,  2, 3),
        (8,  1, 15, 2),
        (9,  2, 40, 5),
        (10, 1, 38, 3)
     ) AS a(socio_id, plan, dias, antiguedad)
JOIN tipos_membresia t ON t.id = a.plan
CROSS JOIN LATERAL generate_series(a.antiguedad, 0, -1) AS k
ORDER BY a.socio_id, k DESC;

-- Cada membresia se paga completa el dia que empieza, menos dos de las
-- actuales: Rosa (5) dejo un adelanto de 50 y Patricia (7) todavia no paga.
-- "actual" = la de id mayor de cada socio (se insertaron en orden).
INSERT INTO pagos (membresia_id, monto, metodo, fecha_pago)
SELECT m.id,
       CASE WHEN m.socio_id = 5 AND m.id = ultima.id THEN 50 ELSE m.precio_acordado END,
       (ARRAY['efectivo', 'yape', 'tarjeta', 'transferencia'])[1 + m.id % 4],
       m.fecha_inicio
FROM membresias m
JOIN LATERAL (SELECT MAX(id) AS id FROM membresias x WHERE x.socio_id = m.socio_id) AS ultima ON true
WHERE m.socio_id BETWEEN 4 AND 10
  AND NOT (m.socio_id = 7 AND m.id = ultima.id);

-- Asistencia de las ultimas 4 semanas (sin contar hoy) para Lucia, Carlos,
-- Ana y los socios 4 a 10.
--   * Quien viene cada dia sale de una cuenta fija con el dia y el socio
--     (siempre el mismo resultado), con mas gente de lunes a viernes y
--     casi nadie el domingo (pesos de dia_semana).
--   * La hora sale de una lista con dos picos, temprano y despues del
--     trabajo; los del plan Basico (06:00 a 14:00) solo vienen de manana.
--   * Si ese dia su membresia ya habia vencido, el intento se guarda como
--     DENEGADO (solo algunos, para no llenar la tabla).
--   * momento se guarda en UTC: la hora local se convierte con
--     ::timestamptz (zona de la PC) y AT TIME ZONE 'utc'.
INSERT INTO ingresos (socio_id, membresia_id, resultado, estado_membresia, motivo, usuario_id, momento)
SELECT c.socio_id,
       m.id,
       CASE WHEN c.dia <= m.fecha_fin THEN 'permitido' ELSE 'denegado' END,
       CASE WHEN c.dia > m.fecha_fin THEN 'vencida'
            WHEN m.fecha_fin - c.dia <= 5 THEN 'por-vencer'
            ELSE 'vigente' END,
       CASE WHEN c.dia > m.fecha_fin THEN 'vencida' END,
       1,
       ((c.dia + make_interval(hours => c.hora, mins => c.minuto))::timestamptz) AT TIME ZONE 'utc'
FROM (
  SELECT s.socio_id,
         (CURRENT_DATE - d) AS dia,
         CASE WHEN t.horario_fin IS NOT NULL
              THEN (ARRAY[6, 6, 7, 7, 8, 9, 10, 12])[1 + (d * 5 + s.socio_id * 3) % 8]
              ELSE (ARRAY[6, 7, 7, 8, 9, 12, 13, 17, 18, 18, 19, 19, 20, 21])[1 + (d * 5 + s.socio_id * 3) % 14]
         END AS hora,
         (d * 17 + s.socio_id * 11) % 60 AS minuto,
         d
  FROM generate_series(1, 27) AS d
  CROSS JOIN (VALUES (1), (2), (3), (4), (5), (6), (7), (8), (9), (10)) AS s(socio_id)
  JOIN LATERAL (SELECT tipo_membresia_id FROM membresias x WHERE x.socio_id = s.socio_id
                ORDER BY fecha_fin DESC LIMIT 1) AS u ON true
  JOIN tipos_membresia t ON t.id = u.tipo_membresia_id
  WHERE (d * 7 + s.socio_id * 13) % 10 <
        (ARRAY[8, 6, 7, 6, 7, 4, 1])[EXTRACT(ISODOW FROM CURRENT_DATE - d)::int]
) AS c
-- La membresia que tenia ese dia: la ultima que ya habia empezado.
JOIN LATERAL (SELECT id, fecha_fin FROM membresias x
              WHERE x.socio_id = c.socio_id AND x.fecha_inicio <= c.dia
              ORDER BY x.fecha_fin DESC LIMIT 1) AS m ON true
WHERE NOT (c.socio_id = 3 AND c.dia >= CURRENT_DATE - 4)   -- Ana esta congelada desde hace 4 dias
  AND (c.dia <= m.fecha_fin OR c.d % 3 = 0)
ORDER BY 7;

-- Y algunos de hoy, para que «Asistencia del dia» no salga vacia.
INSERT INTO ingresos (socio_id, membresia_id, resultado, estado_membresia, motivo, usuario_id, momento) VALUES
  (4, (SELECT MAX(id) FROM membresias WHERE socio_id = 4), 'permitido', 'vigente',    NULL,     1, (now() AT TIME ZONE 'utc') - INTERVAL '2 hours'),
  (6, (SELECT MAX(id) FROM membresias WHERE socio_id = 6), 'permitido', 'por-vencer', NULL,     1, (now() AT TIME ZONE 'utc') - INTERVAL '80 minutes'),
  (7, (SELECT MAX(id) FROM membresias WHERE socio_id = 7), 'permitido', 'vigente',    NULL,     1, (now() AT TIME ZONE 'utc') - INTERVAL '50 minutes'),
  (9, (SELECT MAX(id) FROM membresias WHERE socio_id = 9), 'denegado',  'vencida',   'vencida', 1, (now() AT TIME ZONE 'utc') - INTERVAL '3 hours');

-- Dos sesiones de Lucia en la estacion de ejercicio, para que su ficha no salga vacia.
INSERT INTO sesiones_ejercicio (socio_id, usuario_id, segundos, creado_en) VALUES
  (1, 1, 540, (now() AT TIME ZONE 'utc') - INTERVAL '3 days'),
  (1, 1, 420, (now() AT TIME ZONE 'utc') - INTERVAL '1 day');

INSERT INTO series_ejercicio (sesion_id, orden, ejercicio, repeticiones, correctas, segundos) VALUES
  (1, 1, 'sentadilla', 12, 10, 48), (1, 2, 'sentadilla', 12, 11, 50), (1, 3, 'curl', 10, 10, 35),
  (2, 1, 'press', 10, 8, 40), (2, 2, 'jumping', 25, 25, 45);

-- Comprobacion rapida
SELECT 'usuarios' AS tabla, COUNT(*) AS filas FROM usuarios
UNION ALL SELECT 'configuracion', COUNT(*) FROM configuracion
UNION ALL SELECT 'rostros_socio', COUNT(*) FROM rostros_socio
UNION ALL SELECT 'fotos_socio', COUNT(*) FROM fotos_socio
UNION ALL SELECT 'sesiones_ejercicio', COUNT(*) FROM sesiones_ejercicio
UNION ALL SELECT 'series_ejercicio', COUNT(*) FROM series_ejercicio
UNION ALL SELECT 'tipos_membresia', COUNT(*) FROM tipos_membresia
UNION ALL SELECT 'socios', COUNT(*) FROM socios
UNION ALL SELECT 'membresias', COUNT(*) FROM membresias
UNION ALL SELECT 'pagos', COUNT(*) FROM pagos
UNION ALL SELECT 'fichas_medicas', COUNT(*) FROM fichas_medicas
UNION ALL SELECT 'ingresos', COUNT(*) FROM ingresos;
