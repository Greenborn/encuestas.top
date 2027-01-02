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
PORT=3000

# Base de datos MariaDB
DB_HOST=localhost
DB_PORT=3306
DB_NAME=encuestas_db
DB_USER=tu_usuario
DB_PASSWORD=tu_password

# Servicio SSO (URL_AUTH_SERVICE tiene prioridad sobre SSO_SERVICE_URL)
URL_AUTH_SERVICE=https://auth.greenborn.com.ar

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=10

# CORS
CORS_ORIGIN=http://localhost:5177

# Encuestas sin cuenta (ver backend/.env.example para todos los límites)
ANON_SECRET=            # obligatorio, mínimo 32 caracteres; sin él el servidor no arranca
ANON_ENABLED=false      # "true" habilita crear y votar sin cuenta
```

3. **Configurar base de datos:**
```bash
# Ejecutar migraciones
npx knex migrate:latest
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
GET    /api/encuestas              # Listar encuestas (?page, ?limit hasta 100, ?search, ?mias=1)
GET    /api/encuestas/:id          # Obtener encuesta
DELETE /api/encuestas/:id          # Eliminar encuesta
GET    /api/encuestas/:id/invitaciones # Códigos de invitación (solo el dueño)
```

`GET /api/encuestas/:id/invitaciones` devuelve `data.titulo` y `data.invitaciones` (`numero`, `codigo`, `usada`), con `Cache-Control: no-store`. El dueño se identifica con su sesión o con `X-Anon-Token`, según cómo creó la encuesta. Si la encuesta no existe o no es de modo `invitacion`, responde `404 POLL_NOT_FOUND_OR_UNAUTHORIZED`.

### 🎯 Opciones de Encuesta
```
POST   /api/encuestas/:id/opciones           # Agregar opción
GET    /api/encuestas/:id/opciones           # Listar opciones
PUT    /api/encuestas/:id/opciones/:opcionId # Actualizar opción
DELETE /api/encuestas/:id/opciones/:opcionId # Eliminar opción
```

Las encuestas se crean con al menos 2 opciones en todos los modos, sin máximo (el cuerpo del pedido admite hasta 100 KB). Borrar una opción que ya tiene votos o cambiarle el texto responde `400 OPTION_HAS_VOTES` (el color sí se puede cambiar).

### 🗳️ Votación
```
POST /api/encuestas/:id/votar      # Votar en encuesta
GET  /api/encuestas/:id/resultados # Obtener resultados
```

### 👤 Usuario
```
GET /api/usuarios/mis-votos        # Historial de votos del usuario
GET /api/usuarios/perfil           # { apodo } (null si todavía no eligió)
PUT /api/usuarios/apodo            # { apodo } elegir o cambiar el apodo
```

El apodo es el único nombre que se muestra a otras personas; no se completa con datos de la cuenta y hace falta para comentar y proponer opciones (`403 NICKNAME_REQUIRED`). De 3 a 30 caracteres: letras latinas, números, espacios, puntos y guiones, con al menos una letra; los espacios repetidos se colapsan y hay nombres reservados. Es único sin distinguir mayúsculas ni tildes (`409 NICKNAME_TAKEN`), para que nadie pueda hacerse pasar por otra persona. Una cuenta suspendida no puede cambiarlo. Límite: `APODO_LIMIT` (10) por hora y cuenta. Los comentarios muestran el apodo vigente; quien no tiene figura como «Usuario sin apodo».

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
`encuesta.modo` no cambia después de crear la encuesta:

- `google` (por defecto con sesión): exige sesión SSO para votar.
- `anonima` (por defecto sin sesión): se vota sin cuenta, un voto por navegador; resultados orientativos.
- `invitacion`: un voto por código. Al crearla se indica `cantidad_invitaciones` (2 a 500) y, opcionalmente, `requiere_google` (booleano). Para votar se envía el código en el campo `invitacion` del cuerpo (si no es válido: `403 INVITATION_INVALID`); con `requiere_google`, además se exige sesión y cada cuenta vota una sola vez. Para consultar el detalle como invitado, el código va en la cabecera `X-Invitacion`.

Sin sesión se pueden crear encuestas `anonima` o `invitacion` (requiere `ANON_ENABLED` y `X-Anon-Token`), con fecha de cierre obligatoria de hasta `ANON_MAX_DURATION_DAYS` (90). Más detalle en `PLAN_ENCUESTAS_ANONIMAS.md` y, para retirar contenido, en `MODERACION.md`.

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
│   ├── auth/                # Sesión SSO, identidad anónima, invitaciones, propiedad
│   │   ├── anonimo.js
│   │   ├── invitacion.js
│   │   ├── propiedad.js
│   │   └── sso.js
│   ├── controllers/         # encuestas, opciones, votos, estadísticas
│   ├── database/
│   │   ├── migrations/      # Migraciones de BD
│   │   └── connection.js    # Conexión Knex
│   ├── middleware/
│   │   ├── anonLimiters.js  # Límites para lo anónimo
│   │   └── rateLimiter.js   # Rate limiting
│   ├── models/
│   │   └── Usuario.js
│   ├── routes/              # encuestas, anonimo, usuarios, estadisticas
│   ├── utils/
│   │   ├── graficos.js
│   │   ├── paginacion.js
│   │   └── porcentaje.js
│   └── app.js               # Configuración Express
├── test/                    # Pruebas (node --test)
├── server.js                # Punto de entrada
├── knexfile.js              # Configuración Knex
├── package.json
└── README.md
```

## 🗄️ Esquema de Base de Datos

Estado tras las migraciones 001 a 010, más el apodo (020).

### Tabla: usuario
- `id_usuario` (VARCHAR(255), PK; las identidades sin cuenta son `anon_` + SHA-256 y las de invitación `inv_` + SHA-256)
- `fecha_registro` (DATETIME)
- `creado_el` (TIMESTAMP)
- `actualizado_el` (TIMESTAMP)
- `tipo` (ENUM `sso` | `anonimo`, por defecto `sso`)
- `apodo` (VARCHAR(30), nulo, único)

### Tabla: encuesta
- `id_encuesta` (INT UNSIGNED, PK, AUTO_INCREMENT)
- `titulo` (VARCHAR(255))
- `descripcion` (TEXT)
- `fecha_creacion` (DATETIME)
- `id_usuario` (VARCHAR(255), FK a usuario)
- `fecha_finalizacion` (DATETIME)
- `resultado_preliminar` (JSON)
- `modo` (ENUM `google` | `anonima` | `invitacion`, por defecto `google`)
- `requiere_google` (BOOLEAN, por defecto `false`)

### Tabla: opcion_encuesta
- `id_opcion` (INT UNSIGNED, PK, AUTO_INCREMENT)
- `id_encuesta` (INT UNSIGNED, FK)
- `texto_opcion` (VARCHAR(255))
- `color` (VARCHAR(7))

### Tabla: voto_encuesta
- `id` (INT UNSIGNED, PK, AUTO_INCREMENT)
- `id_opcion` (INT UNSIGNED, FK)
- `id_encuesta` (INT UNSIGNED, FK)
- `id_usuario` (VARCHAR(255), FK)
- `fecha_creacion` (DATETIME)
- Único: (`id_encuesta`, `id_usuario`)

### Tabla: invitacion
- `id` (INT UNSIGNED, PK, AUTO_INCREMENT)
- `id_encuesta` (INT UNSIGNED, FK, borrado en cascada)
- `numero` (INT UNSIGNED)
- `codigo` (VARCHAR(32), único)
- `usado_por` (VARCHAR(255), nulo; cuenta Google que usó el código, solo con `requiere_google`)
- Únicos: (`id_encuesta`, `numero`) y (`id_encuesta`, `usado_por`)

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
2. Hacer backup de la base. `deploy.sh` ejecuta las migraciones antes de reiniciar; en un despliegue manual, correr `npm run migrate` (ver `deploy/PUBLICAR_ENCUESTAS_ANONIMAS.md`)
3. Iniciar con `npm start`
4. Configurar proxy reverso (nginx/apache)
5. Configurar SSL/TLS

## 📞 Soporte

Para reportar problemas o solicitar características, crear un issue en el repositorio del proyecto.