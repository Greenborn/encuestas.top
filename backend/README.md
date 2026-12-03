# Backend API - Sistema de Encuestas

Backend completo para el sistema de encuestas con integración SSO, desarrollado con Node.js, Express y MariaDB.

## 🚀 Características

- **Autenticación SSO**: Integración con servicio de autenticación externo
- **Rate Limiting**: Protección contra spam y abuso
- **Base de datos**: MariaDB con migraciones Knex
- **Seguridad**: Helmet, CORS, validaciones
- **API RESTful**: Endpoints completos para encuestas, opciones, votos y estadísticas

## 📋 Requisitos

- Node.js >= 22.0.0
- MariaDB >= 10.5
- NPM o Yarn

## 🛠️ Instalación

1. **Clonar e instalar dependencias:**
```bash
cd backend
npm install
```

2. **Configurar variables de entorno:**
```bash
cp .env.example .env
```

Editar `.env` con tus configuraciones:
```env
# Servidor
PORT=3001

# Base de datos MariaDB
DB_HOST=localhost
DB_PORT=3306
DB_NAME=encuestas_db
DB_USER=tu_usuario
DB_PASSWORD=tu_password

# Servicio SSO
SSO_SERVICE_URL=http://localhost:3000

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# CORS
CORS_ORIGIN=http://localhost:3000

# JWT
JWT_SECRET=tu_jwt_secret_muy_seguro

# Logs
LOG_LEVEL=info

# Encuestas sin cuenta (ver backend/.env.example para todos los límites)
ANON_SECRET=            # obligatorio, mínimo 32 caracteres; sin él el servidor no arranca
ANON_ENABLED=false      # "true" habilita crear y votar sin cuenta
```

3. **Configurar base de datos:**
```bash
# Ejecutar migraciones
npx knex migrate:latest

# (Opcional) Ejecutar seeds
npx knex seed:run
```

4. **Iniciar servidor:**
```bash
# Desarrollo
npm run dev

# Producción
npm start
```

## 📚 API Endpoints

### 🏥 Health Check
```
GET /health
```

### 🙈 Identidad sin cuenta
```
GET /api/anonimo/sesion            # Crea o recupera la identidad anónima (Cache-Control: no-store)
```
Devuelve un token firmado (HMAC con `ANON_SECRET`) y fija la cookie `encuestas_top_anon` (HttpOnly, SameSite=Lax, Secure con `NODE_ENV=production`, 1 año). Crear, votar y borrar encuestas sin cuenta exigen la cabecera `X-Anon-Token` (si falta: `403 ANON_REQUIRED`; con `ANON_ENABLED` apagado: `403 ANON_DISABLED`).

### 📊 Encuestas
```
POST   /api/encuestas              # Crear encuesta
GET    /api/encuestas              # Listar encuestas
GET    /api/encuestas/:id          # Obtener encuesta
DELETE /api/encuestas/:id          # Eliminar encuesta
```

### 🎯 Opciones de Encuesta
```
POST   /api/encuestas/:id/opciones           # Agregar opción
GET    /api/encuestas/:id/opciones           # Listar opciones
PUT    /api/encuestas/:id/opciones/:opcionId # Actualizar opción
DELETE /api/encuestas/:id/opciones/:opcionId # Eliminar opción
```

### 🗳️ Votación
```
POST /api/encuestas/:id/votar      # Votar en encuesta
GET  /api/encuestas/:id/resultados # Obtener resultados
```

### 👤 Usuario
```
GET /api/usuarios/mis-votos        # Historial de votos del usuario
```

### 📈 Estadísticas
```
GET /api/estadisticas/generales                    # Estadísticas del sistema
GET /api/estadisticas/encuesta/:id/detalladas      # Estadísticas de encuesta
GET /api/estadisticas/usuario/resumen              # Resumen del usuario
```

## 🔐 Autenticación

El sistema utiliza autenticación SSO. Incluir el token en el header:
```
Authorization: Bearer <token>
```

### Modos de encuesta
`encuesta.modo` vale `google` (por defecto, exige sesión SSO para votar) o `anonima` (se vota sin cuenta, un voto por navegador; resultados orientativos). Sin sesión solo se pueden crear encuestas `anonima`, con fecha de cierre de hasta `ANON_MAX_DURATION_DAYS` (90). El modo no cambia después de crearla. Más detalle en `PLAN_ENCUESTAS_ANONIMAS.md` y, para retirar contenido, en `MODERACION.md`.

## 🛡️ Rate Limiting

- **General**: `GENERAL_RATE_LIMIT_MAX` (600) cada `GENERAL_RATE_LIMIT_WINDOW_MS` (15 min), por IP
- **Votación (encuestas Google)**: 10 votos/15 min
- **Crear encuestas (Google)**: 5 encuestas/hora
- **Sin cuenta, por IP y por hora**: 20 identidades nuevas (`ANON_IDENTITY_LIMIT`), 3 encuestas (`ANON_CREATE_LIMIT`), 30 votos por encuesta (`ANON_VOTE_POLL_LIMIT`), 60 votos en total (`ANON_VOTE_TOTAL_LIMIT`)

Los contadores viven en memoria: se reinician con el proceso y no se comparten entre instancias (con pm2 en cluster se multiplican). Detrás de nginx se usa `trust proxy = loopback`: nginx debe enviar `X-Forwarded-For`.

## 📁 Estructura del Proyecto

```
backend/
├── src/
│   ├── controllers/          # Controladores de la API
│   │   ├── encuestasController.js
│   │   ├── opcionesController.js
│   │   ├── votosController.js
│   │   └── estadisticasController.js
│   ├── database/            # Configuración de base de datos
│   │   ├── migrations/      # Migraciones de BD
│   │   └── connection.js    # Conexión Knex
│   ├── middleware/          # Middlewares personalizados
│   │   ├── auth.js         # Autenticación SSO
│   │   └── rateLimiter.js  # Rate limiting
│   ├── routes/             # Definición de rutas
│   │   ├── encuestas.js
│   │   ├── usuarios.js
│   │   └── estadisticas.js
│   └── app.js              # Configuración Express
├── server.js               # Punto de entrada
├── knexfile.js            # Configuración Knex
├── package.json
└── README.md
```

## 🗄️ Esquema de Base de Datos

### Tabla: usuario
- `tipo` (`sso` | `anonimo`, por defecto `sso`; migración 009)
- `id_usuario` (VARCHAR, PK; las identidades sin cuenta son `anon_` + SHA-256)
- `nombre` (VARCHAR)
- `password_hash` (VARCHAR)
- `fecha_registro` (TIMESTAMP)

### Tabla: encuesta
- `modo` (`google` | `anonima`, por defecto `google`; migración 009)
- `id_encuesta` (INT, PK, AUTO_INCREMENT)
- `titulo` (VARCHAR)
- `descripcion` (TEXT)
- `fecha_creacion` (TIMESTAMP)
- `id_usuario` (VARCHAR, FK)
- `fecha_finalizacion` (TIMESTAMP)
- `resultado_preliminar` (JSON)

### Tabla: opcion_encuesta
- `id_opcion` (INT, PK, AUTO_INCREMENT)
- `id_encuesta` (INT, FK)
- `texto_opcion` (VARCHAR)
- `color` (VARCHAR)

### Tabla: voto_encuesta
- `id` (INT, PK, AUTO_INCREMENT)
- `id_opcion` (INT, FK)
- `id_encuesta` (INT, FK)
- `id_usuario` (VARCHAR, FK)
- `fecha_creacion` (TIMESTAMP)

## 🧪 Pruebas

```bash
npm test    # node --test test/*.test.js: unitarias (token, IP, propiedad) e integración con la API
```

## 🔧 Scripts Disponibles

```bash
npm start          # Iniciar en producción
npm run dev        # Iniciar en desarrollo con nodemon
npm run migrate    # Ejecutar migraciones
npm run rollback   # Revertir última migración
npm run seed       # Ejecutar seeds
npm test           # Ejecutar pruebas
```

## 🚨 Manejo de Errores

La API devuelve respuestas consistentes:

```json
{
  "success": true/false,
  "message": "Mensaje descriptivo",
  "data": { ... },
  "errors": [ ... ]
}
```

## 📝 Logs

Los logs incluyen:
- Timestamp
- Método HTTP
- Ruta
- (La IP no se registra: privacidad en encuestas sin cuenta)
- Errores detallados

## 🔒 Seguridad

- Helmet para headers de seguridad
- CORS configurado
- Rate limiting por IP y usuario
- Validación de entrada con express-validator
- Sanitización de datos

## 🚀 Despliegue

1. Configurar variables de entorno de producción (incluido `ANON_SECRET`, antes de reiniciar)
2. Ejecutar migraciones en BD de producción (`deploy.sh` no migra; ver `deploy/PUBLICAR_ENCUESTAS_ANONIMAS.md`)
3. Iniciar con `npm start`
4. Configurar proxy reverso (nginx/apache)
5. Configurar SSL/TLS

## 📞 Soporte

Para reportar problemas o solicitar características, crear un issue en el repositorio del proyecto.