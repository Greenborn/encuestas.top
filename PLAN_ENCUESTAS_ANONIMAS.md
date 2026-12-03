# Plan: encuestas anónimas sin cuenta de Google

Estado (2026-12-03): fases 0 a 5 implementadas y probadas en local (27 unitarias + 24 de integración en backend, 6 en social_links, E2E en Chromium con 29 casos; migración 009 probada up/down en una base temporal). Fase 6: preparación lista (textos, página `/privacidad-encuestas`, enlace de denuncia, `deploy/PUBLICAR_ENCUESTAS_ANONIMAS.md`, documentación); NO publicado, NO migrada ninguna base real, sin commits. Sin probar: Firefox, Safari/iOS, cookies en producción, revisión legal, backup real, publicación.

Ejecución: cada fase se delega a un subagente Sonnet. Publicar, migrar la base real y hacer commits requieren el OK del usuario.

Dominios confirmados: web `https://encuesta.top`, API `https://api.encuesta.top/api`, compartir `https://social.encuesta.top`; denuncias a `luciano.n.vega@gmail.com`.

## 1. Objetivo

- Cualquier persona puede **crear** una encuesta sin cuenta de Google.
- En esas encuestas, cualquier persona puede **votar** sin cuenta de Google.
- Se permite un voto por navegador, controlado con cookie y localStorage.
- Las encuestas que ya existen siguen pidiendo Google, sin cambios.

## 2. Qué se puede garantizar

| Situación | ¿Se frena el segundo voto? |
|---|---|
| Votar de nuevo o recargar la página | Sí |
| Doble clic o dos pestañas a la vez | Sí, con el índice único de la base |
| Borrar solo las cookies o solo localStorage | Sí, se usa la otra copia |
| Iniciar o cerrar sesión de Google | Sí, en estas encuestas la cuenta no cuenta |
| Borrar cookies **y** localStorage | No; solo lo frena el límite por IP |
| Modo incógnito, otro navegador u otro dispositivo | No; solo lo frena el límite por IP |
| Programa que pide identidades nuevas | No; solo lo frena el límite por IP |

Por eso los resultados son **orientativos**. La interfaz debe decirlo y diferenciarlas de las encuestas con Google.

## 3. Cómo funciona hoy

- Crear y votar exigen sesión (`authSesion` en `backend/src/routes/encuestas.js`).
- La base ya impide dos votos con el mismo `id_usuario` en una encuesta (migración 004).
- La tabla `usuario` guarda solo un id y fechas.
- El frontend ya envía cookies (`withCredentials`), pero el backend no las lee.

## 4. Diseño

### Dos tipos de encuesta

Nueva columna `encuesta.modo`:
- `google` (valor por defecto): pide cuenta, como hoy.
- `anonima`: se vota sin cuenta.

Quien no tiene sesión solo puede crear encuestas `anonima`. Quien tiene sesión elige. El modo no cambia después de crearla.

### Identidad anónima

1. El servidor genera un id al azar y lo firma (HMAC, con `ANON_SECRET`). Ese es el **token**.
2. Lo envía en la cookie `encuestas_top_anon`: `HttpOnly`, `Secure` en producción, `SameSite=Lax`, duración 1 año.
3. También lo devuelve en la respuesta. El frontend lo guarda en localStorage, clave `encuestas_top_anon`.
4. El frontend envía la copia de localStorage en la cabecera `X-Anon-Token`.

El servidor siempre valida la firma. localStorage solo transporta la copia: un "ya voté" escrito ahí no alcanza, porque cualquiera puede editarlo.

| Llega al servidor | Qué hace |
|---|---|
| Cookie y cabecera iguales | Usa ese id |
| Solo cabecera | Usa ese id y recrea la cookie |
| Solo cookie | En `GET /api/anonimo/sesion`, usa ese id y devuelve el token |
| Dos tokens válidos distintos | Usa la cookie, pero rechaza el voto si **cualquiera** ya votó |
| Ninguno válido | En `GET /api/anonimo/sesion`, crea una identidad nueva |

Crear, votar y borrar exigen siempre la cabecera. Si falta o no es válida, responden `403 ANON_REQUIRED`. Así, otra web no puede votar con un formulario oculto. No se usa 401 porque `axios.js` borraría la sesión de Google.

### Dónde se guarda

La identidad anónima es una fila más de `usuario`, con id `anon_` + SHA-256 del id. Votos, dueños, claves foráneas e índice único siguen funcionando sin columnas nuevas. El token nunca se guarda en la base. La fila se crea al crear una encuesta o votar, no al visitar.

### Quién es cada persona

- **Voto en encuesta `anonima`:** siempre la identidad anónima, aun con sesión de Google.
- **Voto en encuesta `google`:** siempre la cuenta.
- **Dueño:** la cuenta si había sesión al crear; si no, la identidad anónima. Si esa persona borra los datos del navegador, pierde el control de la encuesta.

## 5. Fases

### Fase 0 — Preparación
- [x] **Corregir XSS en `social_links/src/routes/encuesta.js`.** Título y descripción entran al HTML sin escapar. Hoy el riesgo exige una cuenta; con este cambio, cualquiera podría insertar código.
- [x] Confirmar el dominio de la API en producción. Web y API deben compartir sitio (ej.: `encuesta.top` y `api.encuesta.top`). Si no, los navegadores pueden bloquear la cookie y solo quedaría localStorage.
- [x] Dejar de enviar `id_usuario` en las respuestas públicas (hoy sale con `encuesta.*`).
- [ ] Hacer backup real (pendiente; se hace al publicar con `deploy/backup-db.sh`). `deploy.sh` no corre migraciones: hay que ejecutar `npm run migrate` a mano o agregarlo (resuelto en `deploy/PUBLICAR_ENCUESTAS_ANONIMAS.md`, sin modificar `deploy.sh`).

### Fase 1 — Base de datos
- [x] Migración `009`: `encuesta.modo` (`google` | `anonima`, no nulo, por defecto `google`).
- [x] En la misma migración: `usuario.tipo` (`sso` | `anonimo`, no nulo, por defecto `sso`).
- [x] Probar `up` y `down` en una copia de la base.

### Fase 2 — Backend
- [x] Agregar `cookie-parser` y `ANON_SECRET` en `.env.example`. El servidor no arranca si falta.
- [x] `src/auth/anonimo.js`: generar, firmar y validar token; middleware que deja `req.anon`.
- [x] `GET /api/anonimo/sesion`: crea o recupera la identidad. Con `Cache-Control: no-store`.
- [x] `app.js`: permitir `X-Anon-Token` en **los dos** bloques de CORS.
- [x] `Usuario`: alta que no falle si la fila ya existe.
- [x] Rutas de crear y votar: sesión opcional; cada controlador exige la identidad que corresponde.
- [x] Crear: sin sesión, forzar `modo = anonima`, descartar cualquier otro valor y exigir las opciones.
- [x] Votar: elegir identidad según `modo`; convertir `ER_DUP_ENTRY` en `ALREADY_VOTED` (hoy da error 500).
- [x] Listado y detalle: calcular `ya_voto`, `puede_votar` y `es_propietario` con la misma regla, y devolver `modo`.
- [x] Borrar encuesta y editar opciones: aceptar al dueño anónimo.

### Fase 3 — Protección contra abuso
- [x] Límites por **IP** para lo anónimo. Hoy la clave incluye al usuario: renovar la cookie daría un cupo nuevo.
- [x] Valores iniciales, configurables por `.env`:

| Acción | Límite por IP |
|---|---|
| Pedir identidad nueva | 20 por hora |
| Crear encuesta | 3 por hora |
| Votar en la misma encuesta | 30 por hora |
| Votar en total | 60 por hora |

- [x] No bajar demasiado el límite de voto: una escuela o una red móvil comparte IP entre muchas personas. El límite general (100 pedidos cada 15 min) también puede frenarlas.
- [x] Limitar duración máxima de la encuesta anónima (90 días) y tamaño del pedido (`10mb` → `100kb`).
- [x] Definir cómo retirar contenido ofensivo. Mínimo: correo de denuncia y procedimiento de borrado para quien administra.
- [x] No usar huella del navegador (fingerprinting) ni guardar la IP junto al voto.

### Fase 4 — Frontend
- [x] `src/session/anonimo.js`: leer y guardar el token. Si localStorage está bloqueado, usar memoria.
- [x] `axios.js`: enviar `X-Anon-Token`. Pedir la identidad antes de crear o votar; ante `ANON_REQUIRED`, pedirla de nuevo y reintentar una vez.
- [x] `router/index.js`: quitar `requiresAuth` de `/encuestas/nueva`.
- [x] `NavBar.vue`: "Crear encuesta" ya no lleva al login.
- [x] `EncuestaCrear.vue`: selector de modo con sesión; sin sesión, aviso y opción de ingresar.
- [x] `VotarModal.vue`: pasar por Google solo si `modo = google`.
- [x] `EncuestaDetalle.vue` y `EncuestaCard.vue`: usar `ya_voto` y `puede_votar` del servidor, no `isAuthenticated()`, en modo `anonima`.
- [x] Etiqueta visible: "Sin cuenta" o "Con Google".
- [x] Botón para borrar la encuesta si `es_propietario` (hoy la interfaz no lo tiene).
- [x] Si cookies y localStorage están bloqueados, explicar por qué no se puede votar.

Textos propuestos:
- Crear: "No necesitás cuenta. Vas a poder administrarla solo desde este navegador."
- Votar: "Guardamos un identificador en tu navegador para contar un voto por navegador. No pedimos tu nombre ni tu correo."
- Resultados: "Encuesta sin cuenta: los resultados son orientativos."

### Fase 5 — Pruebas
- [x] Probar cada fila de las tablas de las secciones 2 y 4.
- [x] Token alterado o firmado con otra clave: se rechaza.
- [x] Diez votos simultáneos con la misma identidad: queda uno.
- [x] Otra persona no puede borrar ni editar una encuesta ajena.
- [x] Encuestas `google`: crear y votar igual que antes, incluido el voto pendiente tras el login.
- [ ] Navegadores: Chrome, Firefox y Safari (iOS incluido), normal e incógnito. Hecho solo: Chromium automatizado (E2E). Pendiente: Firefox, Safari/iOS e incógnito a mano.
- [x] Título con `<script>` en el enlace para compartir: se ve como texto.
- [x] Convertir las pruebas de token, voto y permisos en automáticas (hoy el backend no tiene tests).

### Fase 6 — Publicación
- [x] Interruptor `ANON_ENABLED` en `.env`, apagado al principio. Apagado: no se crean ni votan encuestas anónimas, pero se ven sus resultados.
- [ ] Orden: backup → migración → backend y social_links → frontend → encender. Procedimiento escrito en `deploy/PUBLICAR_ENCUESTAS_ANONIMAS.md`; falta ejecutarlo.
- [ ] Actualizar textos legales (pendiente: revisión legal; los textos de greenborn.com.ar no se tocaron). Hecho: portada, `RegistroRequerido.vue`, pie, página `/privacidad-encuestas`, enlace de denuncia y documentación.
- [ ] Vigilar una semana: votos por hora, errores 429 y denuncias.
- [ ] Si algo falla: apagar `ANON_ENABLED`. No revertir la migración: se perdería el modo de cada encuesta.

## 6. Esfuerzo estimado

| Fase | Días |
|---|---|
| 0. Preparación | 0,5 |
| 1. Base de datos | 0,5 |
| 2. Backend | 2 |
| 3. Abuso | 1 |
| 4. Frontend | 2 |
| 5. Pruebas | 1,5 |
| 6. Publicación | 0,5 |
| **Total** | **8** |

## 7. Decisiones aprobadas

1. Quien tiene cuenta de Google **también puede** crear encuestas anónimas.
2. Las encuestas anónimas **aparecen en el listado público**, con la etiqueta "Sin cuenta".
3. **Sin captcha** al inicio. Se agrega si aparece abuso.

## 8. Límites de privacidad

- Una misma identidad anónima enlaza, dentro de la base, los votos de ese navegador en varias encuestas. No se publica.
- El servidor registra la IP de cada pedido en el log (`app.js`). Hay que quitarla o definir cuánto se conserva antes de prometer "anónimo".
- Revisar con quien corresponda los textos legales sobre cookies.
