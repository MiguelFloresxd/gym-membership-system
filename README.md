# GymFit360 — Sistema de membresías para gimnasio

Sistema web para administrar un gimnasio: socios, planes, membresías, pagos, control de ingreso en la puerta (por DNI o **reconocimiento facial**), reportes y configuración. Incluye un visor 3D y una estación de ejercicio hechos en Unity.

Proyecto del curso **Aplicaciones Web II (IS-624)**, Universidad Nacional de Moquegua.

> 🚧 **Proyecto en desarrollo.** Se le siguen agregando módulos cada semana y todavía no hay una versión publicada en línea. Para verlo funcionando, por ahora hay que ejecutarlo en tu PC (ver [Cómo ejecutarlo](#cómo-ejecutarlo)).

## Tecnologías

| Parte | Tecnología |
|---|---|
| Frontend | Angular 22 (componentes standalone, signals), TypeScript |
| Backend | Node.js + Express 5, JWT, bcrypt |
| Base de datos | PostgreSQL (también hay un modo SQLite) |
| Visión por computadora | ONNX Runtime Web con YuNet (detección) y SFace (reconocimiento), en un Web Worker |
| 3D | Unity (WebGL), con un puente hacia Angular |
| Servicios externos | ApisPeru (consulta de DNI en RENIEC) |

## Funcionalidades

- **Inicio de sesión con roles**: `admin` (todo el sistema) y `recepcion` (mostrador).
- **Socios**: alta, edición, papelera y restauración, autocompletado de nombres por DNI (RENIEC).
- **Ficha del socio**: membresía actual, deuda, asistencia, últimos ingresos y foto.
- **Ficha médica**: cuestionario PAR-Q, contacto de emergencia y aptitud calculada.
- **Planes y membresías**: catálogo de planes con horario, contratación, congelar o descongelar y pagos en partes.
- **Check-in (kiosco)**: pantalla de la puerta con su propia credencial. El socio entra con su DNI o mirando a la cámara. Se revisan la membresía, el horario del plan y los minutos de espera entre ingresos.
- **Reconocimiento facial**:
  - El rostro se registra con 5 muestras.
  - El servidor rechaza muestras de personas distintas (422) y rostros ya registrados a nombre de otro socio (409).
  - El umbral de parecido se configura en Configuración.
  - El video nunca sale de la PC: al servidor solo viajan 128 números por cara.
- **Reportes** (solo admin): cobros, ventas por usuario, estado de membresías y asistencia (general y por día).
- **Usuarios y configuración**: datos del gimnasio, RUC, días de aviso, minutos de espera y umbral del rostro.
- **Visor 3D y estación de ejercicio**: hechos en Unity y embebidos en Angular.

## Estructura

```
backend/          API REST (Express)
  controllers/    lógica de cada recurso
  models/         consultas SQL
  routes/         rutas /api/...
  middleware/     autenticación, roles, errores
  services/       consulta de DNI (ApisPeru o simulado)
  utils/          fechas, validación, similitud facial
  db/             conexión y script gymfit360-postgres.sql
  http/           pruebas con REST Client (VS Code)
frontend/         aplicación Angular
  src/app/core/   servicios, modelos, guards, interceptores, visión facial
  src/app/features/  pantallas (socios, check-in, reportes, ...)
  public/modelos/ modelos ONNX de YuNet y SFace
Unity_Android/    proyecto Unity (visor 3D y entrenador)
```

## Cómo ejecutarlo

### Requisitos
- Node.js 20 o superior
- PostgreSQL

### 1. Base de datos
En pgAdmin, crea la base `gymfit360` y ejecuta completo el script `backend/db/gymfit360-postgres.sql`. El script borra y vuelve a crear todas las tablas, con datos de ejemplo.

### 2. Backend
```bash
cd backend
npm install
cp .env.example .env    # y completa PGPASSWORD (y APISPERU_TOKEN si lo tienes)
npm run dev
```
El servidor queda en `http://localhost:3000`.

### 3. Frontend
```bash
cd frontend
npm install
npm start
```
Abre **https://localhost:4200** y acepta el certificado local. Se usa HTTPS porque el navegador solo presta la cámara a páginas seguras. Las llamadas a `/api` pasan al backend por el proxy de `ng serve`.

## Usuarios de prueba

| Correo | Contraseña | Rol |
|---|---|---|
| admin@gymfit.com | Admin123! | admin |
| maria@gymfit.com | Recepcion123! | recepcion |

## Pruebas de la API

En `backend/http/` hay un archivo `.http` por recurso, para la extensión **REST Client** de VS Code. Por ejemplo, `rostro.http` prueba el registro y el reconocimiento facial con vectores de ejemplo.

## Créditos

- Modelos de rostro: [OpenCV Zoo](https://github.com/opencv/opencv_zoo) (YuNet y SFace).
- Guías del curso: Ing. Kevin Jorge Huamani Ordoñez.
