# Plan: adoptar paquetes propios `@greenborn/*` en encuestas.top

> Documento para el agente que implementa. Léelo completo antes de tocar código.
> Reglas de referencia: `AGENTS.md` del monorepo `greenborn_1` (sección "Priorizar los paquetes propios").

## 1. Diagnóstico (estado actual, verificado)

- `encuestas.top` **no declara ningún paquete `@greenborn/*`** en sus `package.json` (`frontend`, `backend`, `social_links`).
- Usa el servicio SSO de Greenborn por HTTP (`https://auth.greenborn.com.ar`), pero con **código propio** que replica lo que ya cubren los paquetes SSO:

| Código propio en encuestas.top | Archivo | Paquete que lo cubre |
|---|---|---|
| Interceptores axios (token + `unique_id`), guardado de sesión en `localStorage` con prefijo `app_mascotas_` | `frontend/src/session/sessionModule.js` (206 líneas) | `@greenborn/vue-greenborn-sso-front` (`installSso`, `storagePrefix`, `keyMap`) |
| Vista de callback de login | `frontend/src/session/components/LoginRedirect.vue` | `SsoCallback` de `@greenborn/vue-greenborn-sso-front` |
| Middleware de sesión SSO + variante opcional | `backend/src/middleware/authSessionMiddleware.js` (96 líneas) | `authMiddleware` / `authMiddlewareOptional` de `@greenborn/express-greenborn-sso-back` (`createSsoAuth`) |
| Middleware de autenticación con `required` | `backend/src/middleware/auth.js` (114 líneas) | Mismo paquete (`authMiddleware`) |
| Rate limiting de votación y creación de encuestas | `backend/src/middleware/rateLimiter.js` | **No se reemplaza**: es específico de la app. El paquete SSO tiene rate limit de login, no de votos. |

- Uso de `req.user`: los controladores leen `req.user.id` (`backend/src/controllers/encuestasController.js`, `opcionesController.js`). El paquete debe devolver el mismo shape (`req.user.id`); **verificarlo antes de reemplazar**.
- `backend/src/app.js` usa `helmet` directamente. El paquete ofrece `securityMiddleware` (Helmet pre-configurado). Decidir si se reemplaza o se mantiene.
- Versiones disponibles en npm (verificado 2026-11-30): `@greenborn/express-greenborn-sso-back` **1.14.0**, `@greenborn/vue-greenborn-sso-front` **1.8.2**.

## 2. Precondiciones (obligatorias antes de empezar)

1. **Cambios sin commitear en el repo**: `git status` muestra `M backend/src/middleware/auth.js`, `M backend/src/middleware/authSessionMiddleware.js`, `M frontend/src/main.js`. Son justamente los archivos a migrar.
   - Revisar el diff (`git diff`) y **no pisar esos cambios**. Si no están claros, preguntar al usuario antes de reescribirlos.
   - Recomendado: commitear o stashear el estado actual en una rama aparte antes de la migración, para tener un punto de rollback.
2. Rama de trabajo propia (no trabajar directo sobre `test`).
3. Instalar dependencias desde **npm registry** (`npm install @greenborn/...@<versión>`), **no** con `file:` a la carpeta del monorepo.
4. Antes de instalar, leer el README de cada paquete (`greenborn_1/<paquete>/README.md`) y verificar los exports reales (`src/index.js`). Los nombres de este plan salen de los READMEs y deben confirmarse.

## 3. Objetivos

- Cero código de sesión/SSO propio duplicado de los paquetes.
- Mismo comportamiento para el usuario final: login con Google, sesión persistente, rutas protegidas y votación/creación de encuestas con usuario identificado.
- **Sesiones existentes no se invalidan**: mantener las claves de `localStorage` actuales (prefijo `app_mascotas_`) vía `storagePrefix`/`keyMap`.

## 4. Fases

### Fase A: backend, SSO (prioridad alta)

1. Agregar `@greenborn/express-greenborn-sso-back@^1.14.0` a `backend/package.json`.
2. Crear un único módulo, p. ej. `backend/src/auth/sso.js`:
   ```js
   const { createSsoAuth } = require('@greenborn/express-greenborn-sso-back');
   const db = require('../config/database');
   module.exports = createSsoAuth({
     knex: db,
     ssoBaseUrl: process.env.URL_AUTH_SERVICE || 'https://auth.greenborn.com.ar',
     logger: console,
     // rbac: false (modelo legacy de un rol); confirmar si encuestas necesita roles
   });
   ```
   (Usar `require` o `import` según cómo esté configurado el backend. `app.js` usa CommonJS.)
3. Reemplazar las importaciones en `routes/encuestas.js`, `routes/usuarios.js`, `routes/estadisticas.js`:
   - `authSessionMiddleware` → `sso.authMiddleware`
   - `authSessionMiddlewareOpcional` → `sso.authMiddlewareOptional`
   - `authMiddleware(true|false)` de `auth.js` → `sso.authMiddleware` / `sso.authMiddlewareOptional`
4. Si `routes/usuarios.js` o `estadisticas.js` solo necesitan el usuario, el paquete cubre ambos casos. Si no, decidir caso por caso.
5. **Eliminar** `auth.js` y `authSessionMiddleware.js` **solo después** de que las pruebas de la Fase C pasen.
6. Verificar que la tabla de usuarios que escribe el paquete (`syncSsoUser`) coincide con la de encuestas (`backend/src/models/Usuario`). Si no coincide, **no migrar** esa parte sin consultar al usuario: es decisión de esquema.

### Fase B: frontend, SSO (prioridad alta)

1. Agregar `@greenborn/vue-greenborn-sso-front@^1.8.2` a `frontend/package.json`.
2. En `frontend/src/main.js`, llamar `installSso(app, {...})` con:
   - `ssoBaseUrl: 'https://auth.greenborn.com.ar'`
   - `ssoRedirect: '/login-redirect'` (la ruta actual, confirmar en `router/index.js`)
   - `storagePrefix: 'app_mascotas_'` para conservar sesiones
   - `nodeApiBaseUrl` apuntando al backend de encuestas (confirmar URL en `services/` o `.env.example`)
3. Reemplazar `sessionModule.js` por el uso del cliente del paquete. Mantener solo lo que el paquete no cubre (si lo hay).
4. Sustituir `LoginRedirect.vue` por `SsoCallback` del paquete (confirmar el nombre exacto de la ruta/componente en el README). Actualizar `sessionRoutes.js`.
5. `router/index.js` línea 49 usa `VITE_SSO_GOOGLE_URL` como fallback. Pasarlo a la config del paquete o dejarlo, pero **que exista una sola fuente de la URL**.
6. Revisar `MiPerfil.vue` y `RegistroRequerido.vue`: son UI de la app, pueden quedarse. Revisar que no dupliquen lógica de sesión.

### Fase C: verificación (obligatoria)

1. `npm install` en `backend` y `frontend` sin errores.
2. `npm run build` del frontend sin errores nuevos.
3. Backend arranca y responde en las rutas de encuestas.
4. Prueba manual del flujo, con `unique_id` y token:
   - login con Google → callback → sesión guardada;
   - recarga de la página mantiene la sesión;
   - votar y crear encuesta con usuario autenticado;
   - acceso sin token a rutas opcionales y protegidas.
5. Si hay tests en el repo, ejecutarlos. Si no hay tests, dejar constancia de que no existen.
6. Para cada prueba, **reportar el resultado real** (exitoso o fallido). No marcar como hecha una prueba que no se ejecutó.

### Fase D: limpieza

1. Borrar código duplicado solo tras pasar la Fase C.
2. Evaluar `helmet` directo en `app.js` vs `securityMiddleware` del paquete. Migrar solo si no cambia la política de seguridad actual; si cambia, consultar.
3. Actualizar `README.md` / `documentacion_servicio_sso.md` de encuestas para apuntar a los paquetes.

## 5. Gaps y reglas (AGENTS.md)

- **Si el paquete no cubre algo que encuestas necesita**, no copiar código al proyecto. Anotar el gap y **consultar al usuario**. Si el gap es genérico, la solución es extender el paquete en `greenborn_1` (retrocompatible), subir versión y publicar; eso requiere confirmación del usuario.
- **No publicar paquetes en npm sin confirmación del usuario.**
- Si algo del paquete no está en su README, leer el código fuente del paquete antes de asumirlo.

## 6. Riesgos

| Riesgo | Mitigación |
|---|---|
| Se pierden sesiones de usuarios logueados | Mantener `storagePrefix: 'app_mascotas_'` y las mismas claves |
| Cambia el `req.user` y rompe controladores | Verificar shape en Fase A.2 antes de borrar nada |
| Esquema de usuarios incompatible con `syncSsoUser` | Verificar en Fase A.6; si no coincide, parar y consultar |
| Se pisan los cambios sin commitear | Precondición 1 |
| Cambio en la política de Helmet/CORS | No tocar Helmet sin revisión (Fase D.2) |

## 7. Entregables

- Código migrado en `backend/` y `frontend/`, con dependencias `@greenborn/*` en `package.json`.
- Archivos propios de SSO eliminados (tras verificación).
- Informe final con: qué se migró, qué se eliminó, resultados reales de la Fase C, gaps detectados y decisiones pendientes para el usuario.
