# Publicar las encuestas sin cuenta (Fase 6)

Guía para quien administra el servidor. Nada de esto se ejecutó: es la preparación. Orden pensado para que la publicación sea reversible con un interruptor (`ANON_ENABLED`).

Datos: web `https://encuesta.top`, API `https://api.encuesta.top/api`, compartir `https://social.encuesta.top`, denuncias `luciano.n.vega@gmail.com`. Procesos pm2 (según `deploy.config.example.json`): `encuestas_top` y `encuestas_top_social`; confirmá los reales en `deploy/deploy.config.json`.

## Qué hacen (y no hacen) los scripts

- `deploy.sh` no lee el `.env` del servidor: lo conserva, porque está ignorado por git y `git checkout -f` / `reset --hard` no toca archivos ignorados. Hace `npm install --omit=dev` en backend y social_links (alcanza para instalar `cookie-parser`, ya declarado en `backend/package.json` y `package-lock.json`), build del frontend y `pm2 restart <proceso> --update-env`.
- `deploy.sh` corre las migraciones antes de reiniciar. Además exige que no haya cambios sin commit en archivos versionados, hace commit del bump de versión y push, antes de conectarse. Todo el trabajo actual está sin commit: commitearlo es decisión tuya.
- `backup-db.sh` hace `mysqldump` por SSH, descarga el `.sql.gz` a `/media/debian/bk_01/encuestas_top_db/` y verifica la línea "Dump completed". Exige la unidad `/media/debian/bk_01` montada. Después copia las imágenes de portada a `/media/debian/bk_01/encuestas_top_db/portadas/` (incremental: solo las que faltan; las borradas en el servidor se conservan). Si fallan las imágenes, el dump queda guardado y el script termina con error. Para restaurarlas, copiá esos `.jpg` a `backend/public/portadas/` (o a `PORTADAS_DIR`), con el usuario de la app como dueño.
- Al reiniciar, el backend ejecuta `validarConfiguracion()` y termina si `ANON_SECRET` falta o tiene menos de 32 caracteres. `dotenv` lee el `.env` del directorio desde donde corre el proceso (`backend/`).

## Orden de pasos

El problema: `deploy.sh` reinicia el backend con el código nuevo, y ese código necesita (a) `ANON_SECRET` en el `.env` y (b) las columnas `encuesta.modo` y `usuario.tipo` de la migración 009. Sin (a) no arranca; sin (b) fallan las consultas. `deploy.sh` migra antes de reiniciar, pero no edita el `.env`. Orden recomendado: preparar el `.env` y migrar a mano antes del deploy, con el código nuevo ya en el servidor. Como la migración es aditiva (columnas con valor por defecto), el backend viejo que sigue corriendo no se rompe con ella.

0. **Commit y push a `main`** (desde tu máquina), sin desplegar. Si no, el paso 3 no encuentra el código nuevo.
1. **Backup y comprobación** (desde tu máquina): `./deploy/backup-db.sh --dry-run`, y luego `./deploy/backup-db.sh`. Comprobá que el archivo existe, que `gzip -t archivo` no da error y que `zcat archivo | tail -n 3` muestra "Dump completed". Idealmente probá restaurarlo en una base temporal. Sin backup verificado, no seguir.
2. **Editar el `.env` del servidor** (`backend/.env`), sin pegar secretos en el repo ni en el historial de la terminal compartida. Generar el secreto en el servidor:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   y agregar:
   ```env
   ANON_SECRET=<el valor generado>
   ANON_ENABLED=false
   NODE_ENV=production
   CORS_ORIGIN=https://encuesta.top
   ```
   - `ANON_SECRET` tiene que estar **antes** del reinicio: sin él el backend no arranca. Guardalo también en tu gestor de contraseñas. **Cambiarlo después invalida todas las identidades** (los navegadores pierden el control de sus encuestas y pueden volver a votar).
   - `NODE_ENV=production` activa el atributo `Secure` de la cookie (solo se envía por HTTPS) y la configuración `production` de knex.
   - `CORS_ORIGIN` debe ser exactamente el origen del frontend, sin barra final, porque se usa con credenciales.
   - Los límites (`ANON_*`, `GENERAL_RATE_LIMIT_*`) tienen valores por defecto; ver `backend/.env.example`.
3. **Subir el código sin reiniciar nada**: en el servidor, en el directorio de la app, `git fetch origin` y `git checkout -f -B main origin/main` (lo mismo que hace `deploy.sh`). Los procesos que ya corren siguen con el código viejo. Pero si el backend se reinicia solo antes del paso 4, arranca con el código nuevo y fallan las consultas: hacé los pasos 3 a 5 seguidos. Después: `cd backend && npm install --omit=dev` (instala `cookie-parser`) y `cd ../social_links && npm install --omit=dev`.
   Alternativa: omitir los pasos 3 y 4 y dejar que `deploy.sh` (paso 5) suba el código, migre y reinicie; el `.env` del paso 2 tiene que estar listo antes.
4. **Migrar** (ya con el `.env` listo): `cd backend && NODE_ENV=production npm run migrate`. Debe aplicar las pendientes, entre ellas `009_add_modo_encuesta_y_tipo_usuario` y `010_add_encuesta_por_invitacion`. Comprobar: `DESCRIBE encuesta;` muestra `modo` (default `google`) y `DESCRIBE usuario;` muestra `tipo` (default `sso`). Las encuestas existentes quedan en `google`.
5. **Desplegar con `./deploy/deploy.sh`** (desde tu máquina, tras commitear y con la rama correcta). Corre las migraciones (si ya se aplicaron en el paso 4, no hay pendientes) y reinicia backend y social_links. Revisá `pm2 logs` en busca de errores de arranque.
6. **Comprobaciones con `ANON_ENABLED=false`** (ver abajo).
7. **Encender**: cambiar a `ANON_ENABLED=true` en el `.env` y `pm2 restart <proceso del backend> --update-env`. Repetir las comprobaciones.

### Migraciones en `deploy.sh`

Desde ahora `deploy.sh` muestra `migrate:status` y ejecuta `npm run migrate` antes de reiniciar. Si la migración falla, no reinicia (el código nuevo ya queda en disco). No hace backup: corré `backup-db.sh` antes de desplegar.

## Comprobaciones tras publicar

Con `ANON_ENABLED=false`:
- `curl -s https://api.encuesta.top/health` responde `success: true`.
- La web carga, el listado muestra las encuestas existentes con la etiqueta "Con Google" y se puede votar con Google como antes.
- Crear o votar sin cuenta responde `403` con `ANON_DISABLED`; los resultados de encuestas sin cuenta (si hubiera) se siguen viendo.
- La página `https://encuesta.top/#/privacidad-encuestas` carga.

Con `ANON_ENABLED=true`:
- **Cookie**: `curl -si -H "Origin: https://encuesta.top" https://api.encuesta.top/api/anonimo/sesion` debe incluir `Set-Cookie: encuestas_top_anon=...; Max-Age=31536000; Path=/; HttpOnly; Secure; SameSite=Lax` y `Cache-Control: no-store`. Si falta `Secure`, `NODE_ENV` no es `production` en el proceso (reiniciar con `--update-env`).
- **CORS con credenciales**: en esa misma respuesta, `Access-Control-Allow-Origin: https://encuesta.top` y `Access-Control-Allow-Credentials: true`. Preflight: `curl -si -X OPTIONS -H "Origin: https://encuesta.top" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: x-anon-token,content-type" https://api.encuesta.top/api/encuestas` debe permitir `X-Anon-Token`.
- **En el navegador** (DevTools, pestaña Aplicación): la cookie `encuestas_top_anon` aparece para `api.encuesta.top` y localStorage tiene `encuestas_top_anon` en `encuesta.top`. Crear una encuesta sin cuenta, votar, recargar y comprobar que no deja votar de nuevo.
- **IP real (`X-Forwarded-For`)**: el backend usa `trust proxy = loopback`, es decir, confía en `X-Forwarded-For` solo si el pedido llega desde 127.0.0.1. Verificar que nginx (el que atiende `api.encuesta.top`) tenga `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` y haga proxy a localhost. Prueba: pedir 21 identidades nuevas desde dos redes distintas no debe bloquear a la segunda; o, mirando temporalmente `req.ip` en un entorno de prueba, comprobar que no es `127.0.0.1`. Si nginx no envía el encabezado, o hay otro proxy/CDN delante (Cloudflare, otro nginx en otra máquina), `req.ip` será la IP del proxy y **todos los visitantes compartirán un solo límite**: en ese caso corregir nginx (por ejemplo con el módulo `realip`) o ajustar `trust proxy` en `backend/src/app.js` antes de encender.

## Vigilancia durante una semana

- Votos por hora: `SELECT DATE_FORMAT(fecha_creacion,'%Y-%m-%d %H:00') h, COUNT(*) FROM voto_encuesta GROUP BY h ORDER BY h DESC LIMIT 48;`
- Encuestas anónimas nuevas: `SELECT COUNT(*) FROM encuesta WHERE modo='anonima' AND fecha_creacion > NOW() - INTERVAL 1 DAY;`
- Errores 429: `pm2 logs <backend>` (el log no registra IP); revisar también el log de nginx para los 429 (qué guarda nginx es configuración aparte).
- Denuncias en `luciano.n.vega@gmail.com`; procedimiento en `backend/MODERACION.md`.

## Apagado de emergencia

Poner `ANON_ENABLED=false` en `backend/.env` y `pm2 restart <backend> --update-env`. Se dejan de crear y votar encuestas sin cuenta; los resultados se siguen viendo. **No revertir la migración**: se perdería el `modo` de cada encuesta y las anónimas pasarían a pedir Google. Para retirar una encuesta puntual, `backend/MODERACION.md`.

## Riesgos conocidos

- **20 identidades nuevas por hora por IP**: en una escuela, oficina o red móvil con muchas personas detrás de una IP, desde la vigésima primera no se podrá votar ni crear hasta que pase la hora. Se sube con `ANON_IDENTITY_LIMIT` (y, si hace falta, `ANON_VOTE_TOTAL_LIMIT` y `ANON_VOTE_POLL_LIMIT`) en el `.env`, más reinicio con `--update-env`. Las IPv6 se agrupan por /64.
- **Bloqueo del paquete SSO**: `@greenborn/express-greenborn-sso-back` bloquea por IP tras 3 tokens inválidos en 5 minutos (valores por defecto del paquete, bloqueo de 5 minutos). Es un límite de otro componente que afecta a las encuestas con Google; en redes compartidas, unas pocas sesiones vencidas pueden bloquear a otras personas con Google desde la misma IP. Depende también de que `req.ip` sea la IP real.
- **Límites en memoria**: se reinician con cada `pm2 restart` (un deploy da cupo nuevo a todos) y no se comparten entre procesos.
- **pm2 en cluster**: si el backend corre con más de una instancia (`pm2 list` muestra el modo), cada instancia cuenta aparte y los límites efectivos se multiplican por la cantidad de instancias. Usar modo `fork` con una instancia, o aceptar el multiplicador y bajar los valores.
- Los resultados sin cuenta son orientativos y los textos legales de greenborn.com.ar siguen sin revisarse con fines de esta función.
