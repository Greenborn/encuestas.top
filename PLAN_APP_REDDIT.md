# Plan: app de encuestas para Reddit (Devvit)

Estado (2026-12-27): propuesta, nada implementado. Hay decisiones del usuario pendientes (sección 17).

Este plan describe una app **nueva y separada** que corre dentro de Reddit. No cambia la web, la API ni `social_links`. Publicar, crear cuentas en Reddit y hacer commits requieren el OK del usuario.

**Cómo leer las fuentes**
- **[V]**: verificado en la documentación oficial de Devvit, con enlace al [commit `48e02fc`](https://github.com/reddit/devvit-docs/tree/48e02fc446fecdabe11d841b7a2202907202b27c) (2026-12-22).
- **[S]**: supuesto o decisión de diseño propia. Hay que validarlo.
- **[P]**: pendiente, no se pudo verificar. Resumen en la sección 18.

Las reglas de Devvit cambian: hay que releerlas antes de enviar la app a revisión.

## 1. Resumen

- **Qué es:** una publicación interactiva para que una comunidad tome decisiones, con votación por orden de preferencia, opción múltiple, voto modificable y reglas de participación visibles.
- **Qué no es:** una copia de encuesta.top en Reddit ni una puerta de entrada a la web. Las reglas prohíben promocionar versiones externas de la app **[V]** ([reglas][reglas]).
- **Datos:** todo vive en el Redis de Devvit. La app funciona sin nuestro servidor.
- **Primer paso:** un MVP pequeño, probado en una comunidad propia, enviado a revisión como app no listada.
- **Mayor riesgo:** los datos personales. Un voto asociado a una persona puede revelar opiniones sensibles. Por eso se guarda poco, no se muestra nunca y se borra pronto.

## 2. Restricciones que definen el diseño

| Regla verificada | Consecuencia |
|---|---|
| Los dominios personales no se aprueban para `fetch` ([política][fetch-pol]) | No se usa la API de encuesta.top. La app no pide permiso HTTP |
| No enlazar ni promocionar versiones externas de la app ([reglas][reglas]) | Sin enlaces ni menciones a encuesta.top dentro de las encuestas |
| Si alguien escribe texto que la app muestra, debe publicarse con autoría que se pueda denunciar, por ejemplo como post o comentario de esa persona ([reglas][reglas]) | La encuesta se publica **a nombre de quien la crea**. Las opciones sugeridas son comentarios |
| No condicionar el uso a comentar, publicar o suscribirse, ni unir esas acciones con otras ([acciones de usuario][acciones]) | Votar, comentar y suscribirse son botones distintos. Nada se exige para ver resultados |
| Prohibido perfilar: opiniones políticas, religión, salud, etc. ([reglas][reglas]) | Sin historial de votos por persona ni cruces entre encuestas |
| Al borrarse un post o una cuenta, hay que borrar sus datos. Se recomienda no guardar datos de usuario más de 30 días ([reglas][reglas]) | Los votos individuales vencen solos; quedan totales |
| Redis está separado por comunidad y no se pueden listar todas las claves ([Redis][redis]) | Sin datos globales. Toda clave se registra en un índice |
| En el feed no puede haber scroll interno ni bloqueo de gestos ([scroll][scroll]) | Vista corta en el feed; lo largo va en modo expandido |
| Cualquiera que cargue la app puede llamar a `/api/` ([fetch][fetch]) | Todos los permisos se verifican en el servidor |
| No usar marcas de Reddit ni clonar otras apps ([reglas][reglas]) | Nombre, ícono y diseño propios |

## 3. Propuesta de valor

**Para quien modera:** "Decidan algo en serio en su comunidad, con reglas claras y un resultado que se entiende".
**Para quien vota:** "Votá en un toque, cambiá de opinión si querés y sabé qué se hace con tu voto".

### Comparación

La columna de encuestas nativas sale de una [fuente de terceros][postpone], no de Reddit. Hay que comprobarla a mano antes de usarla en textos públicos.

| Función | Encuesta nativa | Esta app | Fase |
|---|---|---|---|
| Cantidad de opciones | 2 a 6 **[P]** | 2 a 10 | 1 |
| Duración | 1 a 7 días **[P]** | De 1 hora a 14 días | 1 |
| Opción múltiple con límite | **[P]** | Sí | 1 |
| Cambiar o retirar el voto | **[P]** | Sí, si la encuesta lo permite | 1 |
| Elegir cuándo se ven los resultados | **[P]** | Al votar, siempre o al cerrar | 1 |
| Requisitos para votar | **[P]** | Antigüedad de la cuenta y karma en la comunidad | 1 |
| Orden de preferencia | **[P]** | Sí, con el recuento explicado por rondas | 2 |
| Opciones sugeridas por la comunidad | **[P]** | Sí, por comentarios y con aprobación | 2 |
| Encuestas recurrentes | **[P]** | Sí, con plantillas | 2 |
| Cuestionario de varias preguntas | **[P]** | Sí | 3 |

### Otras apps

Búsqueda acotada en GitHub, sin acceso al directorio de apps de Reddit:

| App | Enfoque |
|---|---|
| [Voting Management Tool][vmt] | Votaciones en hilos de comentarios: propuestas, votos y resultados |
| [Read the Room][rtr] | Juego diario: adivinar cómo votará la comunidad, con rachas y tabla de posiciones |
| [PollPulse Daily][ppd] | Una encuesta por día, con rachas |
| [SIDES][sides] | Encuesta diaria de dos bandos con duelos de cartas |

**Conclusión [S]:** los juegos diarios ya tienen varias opciones. El espacio más claro es la **decisión comunitaria confiable**. No conviene sumar rachas ni predicciones: diluyen la propuesta y se parecen a apps existentes. Antes de la fase 1, el usuario debe revisar a mano el directorio de apps.

### Cinco diferenciadores

1. **Métodos de decisión mejores.** Opción única, múltiple y por orden de preferencia, cada uno con una explicación de una línea.
2. **Ficha de confianza.** Cada encuesta muestra quién puede votar, si se puede cambiar el voto, cuándo cierra y qué datos se guardan. Las reglas no cambian después del primer voto.
3. **Votar sin salir del feed.** Dos toques en encuestas de hasta 5 opciones.
4. **La comunidad propone.** Las opciones nuevas salen de comentarios reales, con autoría y moderación normales.
5. **Resultado útil.** Al cerrar: ganador, diferencia, participación y un resumen listo para comentar.

**Qué no prometer:** resultados "representativos", "a prueba de bots" ni "anónimos". La app cuenta una cuenta, un voto; no una persona, un voto.

## 4. Qué se reutiliza de encuesta.top

El código actual no puede correr tal cual: usa MySQL, archivos en disco y módulos nativos (`sharp`), y Devvit no permite `fs` ni paquetes nativos **[V]** ([Devvit Web][web]).

| Existe hoy | En la app de Reddit |
|---|---|
| `backend/src/utils/porcentaje.js` | Portar la función y sus casos |
| Validación en `encuestasController.js`: título de 3 a 255, descripción hasta 1000, 2 a 10 opciones de hasta 255 | Mantener 2 a 10 opciones; acortar textos para el móvil |
| Voto atómico en `votosController.js` (bloqueo más índice único) | Misma garantía, con otra técnica en Redis (sección 7) |
| Códigos `ALREADY_VOTED`, `POLL_FINISHED`, `OPTION_NOT_FOUND` | Mismos nombres |
| Reglas de `backend/src/auth/privacidad.js` | Idea: el servidor omite las cifras si no se pueden ver |
| `frontend/src/components/ui/ResultBar.vue` y `StatusBadge.vue` | Adaptar; sirven en Vue 3 |
| `frontend/src/utils/helpers.js`: colores, porcentajes, votos | Portar; reemplazar `es-AR` fijo por el idioma activo |
| Reglas de diseño de `PLAN_REDISENO_UI.md` | Mantener: sobrio, contraste AA, objetivos de 44 px, color nunca como único indicador |
| Pruebas de `backend/test/` | Reusar los escenarios: votos simultáneos, permisos, privacidad |
| SSO de Google, identidad anónima, límites por IP, invitaciones | **No aplican.** Reddit aporta la identidad |
| Portadas (`portadas.js`) | No en el MVP. Las imágenes subidas en ejecución deben estar alojadas en Reddit y no hay API para borrarlas **[V]** ([medios][medios]) |

## 5. Alcance y fases

Sin estimación de tiempo: falta validar la plataforma y no hay datos para sostener una cifra. El orden sí es firme; cada fase tiene una condición de salida.

### Fase 0: validar antes de construir
- [ ] El usuario responde las decisiones de la sección 17.
- [ ] El usuario crea o elige la cuenta de Reddit y acepta los términos de desarrollador.
- [ ] Revisar a mano las encuestas nativas y el directorio de apps; completar la tabla de la sección 3.
- [ ] Enviar a r/Devvit las consultas de la sección 18.
- [ ] Prototipo desechable en la comunidad de prueba. Debe comprobar:
  - [ ] vista en el feed de iOS, Android y web;
  - [ ] menú y formulario desde el móvil;
  - [ ] identidad con y sin sesión;
  - [ ] `hSetNX` con pedidos simultáneos;
  - [ ] eventos de borrado de posts y comentarios.
- [ ] Hablar con moderadores de 3 a 5 comunidades sobre qué deciden y qué les falta.

**Salida:** el prototipo funciona en las tres plataformas y al menos dos comunidades quieren probarla.

### Fase 1: MVP
- [ ] Encuestas de opción única y múltiple, de 2 a 10 opciones.
- [ ] Crear desde el menú de la comunidad. Por defecto, solo moderadores; un ajuste habilita a todos.
- [ ] Publicación a nombre de quien crea, con vista previa y confirmación.
- [ ] Votar, cambiar y retirar el voto.
- [ ] Resultados: al votar, siempre o al cerrar.
- [ ] Requisitos opcionales: antigüedad de cuenta y karma en la comunidad.
- [ ] Cierre automático y manual.
- [ ] Texto alternativo para old Reddit, buscadores y AutoModerator.
- [ ] Borrado por post eliminado, retiro del voto y vencimiento automático.
- [ ] Español e inglés; modo claro y oscuro.
- [ ] Ayuda, privacidad, términos y vía de reporte.

**Salida:** pruebas de la sección 13 aprobadas, app aprobada como no listada y piloto sin errores de conteo.

### Fase 2: lo que la hace superior
- [ ] Orden de preferencia con segunda vuelta instantánea.
- [ ] Opciones sugeridas desde comentarios.
- [ ] Plantillas y encuestas recurrentes.
- [ ] Resumen final en un comentario fijado por la app, si quien modera lo activa.
- [ ] Botón "Compartir" nativo (`showShareSheet`).
- [ ] Actualización en vivo solo para encuestas con resultados siempre visibles.
- [ ] Requisito opcional de usuario aprobado.

**Salida:** revisión aprobada y recién entonces pedido de listado público.

### Fase 3: ampliar según uso real
- [ ] Cuestionarios de hasta 5 preguntas, en modo expandido.
- [ ] Puntaje de 1 a 5 con distribución, no solo promedio.
- [ ] Panel de moderación con encuestas abiertas y cerradas.
- [ ] Exportar totales en CSV.
- [ ] Más idiomas.

### Fase 4 (opcional): sincronización con encuesta.top
Solo si la fase 3 muestra demanda (sección 12).

### Fuera de alcance
- Texto libre dentro de la app y respuestas abiertas.
- Mostrar quién votó qué, incluso a moderadores.
- Cruces por flair, karma u otro rasgo. Con grupos chicos permiten identificar votos y se acercan al perfilado prohibido.
- Votos ponderados, pagos, premios y apuestas.
- IA: exige `fetch`, términos y revisión adicional, y no hace falta.
- Vincular cuentas de encuesta.top. Obliga a cumplir SOC 2 Type II y una prueba de penetración reciente **[V]** ([reglas][reglas]).

## 6. Arquitectura

```text
Post en Reddit
 ├─ Vista en el feed (inline.html): pregunta, opciones, votar, resultados
 └─ Vista expandida (app.html): más opciones, orden, ayuda, gestión
        │ fetch /api/*  (identidad provista por Devvit)
        ▼
Servidor Devvit (Express, sin estado)
 ├─ rutas /api/*                 vistas
 ├─ rutas /internal/*            menú, formularios, eventos, tareas
 ├─ dominio puro                 validación, conteo, orden, permisos
 └─ repositorio                  único módulo que toca Redis
        ├─ Redis por comunidad
        ├─ API de Reddit (posts, comentarios, permisos)
        └─ Scheduler (cierre, limpieza, recurrentes)
```

| Tema | Elección | Motivo |
|---|---|---|
| Plataforma | Devvit Web 0.15 | Blocks está obsoleto **[V]** ([FAQ][faq]) |
| Lenguaje | TypeScript | Es lo que usan los ejemplos oficiales; evita errores de contrato |
| Servidor | Express | La documentación da ejemplos en Express y Hono **[V]**; Express ya se usa en el proyecto |
| Interfaz | Vue 3 con Vite | Reutiliza componentes. La vista del feed debe medirse: si no carga en menos de 1 segundo, pasar esa vista a JavaScript sin framework |
| Validación | Módulo compartido entre cliente y servidor | El servidor siempre decide |
| Entorno | Node 24.18 o posterior **[V]** ([inicio][inicio]) | Requisito de las guías |

Límites a respetar **[V]** ([Devvit Web][web], [FAQ][faq]): 30 s por pedido, 4 MB de entrada, 10 MB de respuesta, sin procesos permanentes. El paquete completo no puede superar 32 MB ([cambios][cambios]).

**Ubicación [S]:** repositorio propio. `devvit publish` envía el código fuente a revisión; separarlo evita mandar código de encuesta.top por error.

**Permisos mínimos:**

```json
{
  "permissions": {
    "http": { "enable": false },
    "redis": true,
    "media": false,
    "realtime": false,
    "reddit": { "enable": true, "asUser": ["SUBMIT_POST"] }
  }
}
```

HTTP viene habilitado por defecto, por eso se apaga de forma explícita **[V]** ([configuración][config]). `SUBMIT_COMMENT` y `realtime` se agregan en la fase 2, si se usan.

## 7. Datos en Redis

### Límites verificados ([Redis][redis])

| Límite | Valor |
|---|---|
| Almacenamiento por comunidad | 5 GB publicada; 100 MB sin publicar |
| Comandos | 40.000 por segundo por comunidad |
| Tamaño de pedido | 5 MB |
| Transacciones simultáneas | 20 o 30: la documentación se contradice. **Diseñar para 20** |
| Duración de una transacción | 5 s |
| No disponible | Pipelining, listas, conjuntos simples, listado global de claves |

### Claves

`{p}` es el id del post (`t3_...`).

| Clave | Tipo | Contenido | Vida |
|---|---|---|---|
| `v1:poll:{p}` | hash | tipo, opciones con id fijo, reglas, estado, apertura, cierre, versión | Hasta que se borre el post |
| `v1:counts:{p}` | hash | `opt:{id}` → votos; `voters` → participantes | Hasta que se borre el post |
| `v1:ballots:{p}` | hash | id de usuario → voto compacto, ej. `2` o `3,1,4` | Cierre + 7 días, máximo 30 desde la apertura |
| `v1:lock:{p}:{u}` | texto | bloqueo breve al cambiar el voto | 60 s |
| `v1:result:{p}` | texto JSON | resultado final y rondas | Hasta que se borre el post |
| `v1:idx:open` | conjunto ordenado | post → fecha de cierre | Se quita al cerrar |
| `v1:idx:purge` | conjunto ordenado | post → fecha de limpieza de votos | Se quita al limpiar |
| `v1:idx:all` | conjunto ordenado | post → fecha de creación | Se quita al borrar |
| `v1:suggest:{p}` | hash | id de comentario → id de opción y estado (fase 2) | Igual que la encuesta |
| `v1:recurring` | hash | plantillas recurrentes (fase 2) | Hasta que se quiten |
| `v1:metrics:{día}` | hash | contadores sin identidad | 90 días |

Reglas:
- El autor **no se guarda**: se consulta en el post cuando hace falta.
- No se guardan nombres de usuario, karma, antigüedad ni flair. Se evalúan al votar y se descartan.
- Los datos fijos (tipo, opciones, cierre) también van en `postData` para dibujar la vista sin esperar al servidor. Máximo 2 KB y visible para cualquiera **[V]** ([postData][postdata]): **nunca incluir votos ni cifras ocultas**. Si no entra, se envía solo el tipo y el resto se pide a la API.
- `v1:` permite migrar. Las migraciones van en `onAppUpgrade`, por lotes y repetibles sin daño.

**Capacidad [S]:** con unos 100 bytes por voto, 100.000 votos ocupan cerca de 10 MB. Hay que medirlo con datos reales.

### Registrar un voto

La fuente de verdad son los votos (`ballots`); los contadores son una copia rápida.

**Primer voto**
1. Validar sesión, estado, cierre, requisitos y opciones.
2. `hSetNX(ballots, usuario, voto)`. Es atómico: con dos pedidos simultáneos, solo uno gana.
3. Si ganó, sumar en `counts` con `hIncrBy`.
4. Si perdió, devolver el voto guardado. Si es igual al enviado, es un reintento y se responde con éxito.

Se evita una transacción por voto porque una encuesta popular agotaría el cupo simultáneo.

**Cambiar o retirar**
1. Tomar `lock` con `set` y `nx`, con vencimiento de 60 s (más que los 30 s de un pedido).
2. Releer el voto, actualizar y corregir los contadores con la diferencia.
3. Liberar el bloqueo. Si estaba tomado, responder `VOTE_BUSY`.

El primer voto también debe tomar este bloqueo: evita que un retiro inmediato se cruce con el alta.

**Si falla entre guardar y contar:** los contadores quedan desfasados, el voto no se pierde. Se corrige al cerrar.

**Cierre definitivo**
1. Marcar la encuesta como `closing`; desde ahí no se aceptan votos.
2. Esperar 60 s para que terminen los pedidos en curso.
3. Recontar **desde los votos** con `hScan`, por lotes y guardando el avance.
4. Guardar `result`, pasar a `closed` y programar la limpieza.

Mientras recuenta, la vista dice "Contando votos". Nunca se muestra un resultado final sin recuento.

### Orden de preferencia (fase 2)

- Se puede ordenar una parte de las opciones; no hace falta ordenar todas.
- En cada ronda se elimina la opción con menos primeras preferencias, hasta que una supera la mitad de los votos vigentes.
- Empate para eliminar: sale la que tuvo menos votos en la ronda anterior donde difieran. Si persiste, se declara empate y se muestra; **no se sortea en secreto**.
- El resultado muestra cada ronda y los votos agotados.
- Con la encuesta abierta se muestran solo las primeras preferencias, con la leyenda "parcial".

## 8. Endpoints

La identidad sale siempre de `context.userId`, presente solo con sesión **[V]** ([sin sesión][sinsesion]). Nunca se acepta un usuario enviado por el cliente. El post sale de `context.postId`.

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /api/poll` | Todos | Encuesta, estado, mi voto y resultados **si se pueden ver** |
| `PUT /api/vote` | Con sesión y requisitos | Crea o cambia el voto. Repetible sin duplicar |
| `DELETE /api/vote` | Quien votó | Retira el voto y borra el registro |
| `GET /api/results` | Según visibilidad | Totales, con caché breve |
| `POST /api/poll/close` | Autor o moderador | Cierra antes de tiempo |
| `POST /api/poll/create` | Según ajuste | Crea desde la vista expandida |
| `GET /api/manage` | Moderadores | Encuestas de la comunidad (fase 3) |

| Ruta interna | Origen |
|---|---|
| `/internal/menu/create`, `/internal/menu/close`, `/internal/menu/delete-data` | Menú |
| `/internal/form/create` | Formulario |
| `/internal/on/install`, `/internal/on/upgrade` | Instalación y actualización |
| `/internal/on/post-delete`, `/internal/on/comment-delete` | Borrados |
| `/internal/cron/sweep` | Cierre, recuento y limpieza |
| `/internal/cron/recurring` | Recurrentes (fase 2) |

Las rutas de eventos, menú y tareas deben empezar con `/internal/`; las de la vista, con `/api/` **[V]** ([configuración][config], [Devvit Web][web]).

**Respuesta de `GET /api/poll`:**

```json
{
  "success": true,
  "data": {
    "poll": { "type": "single", "status": "open", "closesAt": "2026-12-30T18:00:00Z",
              "options": [{ "id": 1, "text": "Opción A" }] },
    "me": { "loggedIn": true, "canVote": true, "reason": null, "ballot": null },
    "results": null
  }
}
```

`results` es `null` cuando no se pueden ver. Ocultar cifras solo en pantalla no sirve: se leerían en la respuesta.

**Errores:** `LOGIN_REQUIRED`, `NOT_ELIGIBLE` (con motivo), `POLL_FINISHED`, `ALREADY_VOTED` (cuando no se permite cambiar), `OPTION_NOT_FOUND`, `INVALID_BALLOT`, `VOTE_BUSY`, `NOT_ALLOWED`, `STORAGE_FULL`.

**Tareas programadas:** hay un máximo de 10 recurrentes por comunidad y 60 creaciones y 60 entregas de `runJob` por minuto **[V]** ([scheduler][scheduler]). Por eso una sola tarea por minuto recorre `idx:open` e `idx:purge`; no se crea una por encuesta. Además, el servidor compara la hora al votar: si la tarea se atrasa, igual no entran votos tarde.

**Tiempo real (fase 2):** máximo 100 mensajes por segundo por comunidad **[V]** ([FAQ][faq]). Se envía como mucho uno cada 2 segundos por encuesta. Nunca se emiten cifras ocultas, porque el cliente puede suscribirse a cualquier canal. En el MVP alcanza con actualizar al votar y al volver a la vista.

## 9. Experiencia de uso

### En el feed

Alturas: 320 px (`REGULAR`) o 512 px (`TALL`); ancho aproximado de 288 a 880 px **[V]** ([posts][posts]). Reddit pide cargar en menos de 1 segundo, Lighthouse mayor que 80 y solo toques o clics **[V]** ([vistas][vistas]).

```text
┌──────────────────────────────────┐
│ Elegí una · Cierra en 2 días     │
│ ┌──────────────────────────────┐ │
│ │ ○ Opción A                   │ │
│ │ ○ Opción B                   │ │
│ │ ○ Opción C                   │ │
│ └──────────────────────────────┘ │
│ [ Votar ]                        │
│ 128 votos · Reglas y privacidad  │
└──────────────────────────────────┘
```

- La pregunta es el título del post; no se repite dentro.
- Se elige y se confirma con "Votar": dos toques evitan votos accidentales al deslizar.
- Hasta 5 opciones cortas entran en el feed. Con más opciones, textos largos u orden de preferencia, el botón "Abrir para votar" lleva a la vista expandida.
- Botones y opciones de al menos 44 px. Sin scroll interno, arrastre ni animaciones en bucle.
- Al votar, las opciones se convierten en barras en el mismo lugar. Mi voto lleva un ícono y texto, no solo color.
- El total se oculta si la encuesta oculta resultados y así se configuró.

### Estados

| Estado | Qué se ve |
|---|---|
| Cargando | Opciones de `postData` y botón desactivado |
| Sin sesión | Se puede elegir. Al tocar "Votar": "Ingresá a Reddit para que tu voto cuente" |
| No cumple requisitos | Motivo concreto: "Esta encuesta pide cuentas de 30 días o más" |
| Votó | Resultados o "Vas a ver los resultados cuando cierre", con "Cambiar voto" |
| Contando | "La encuesta cerró. Estamos contando los votos" |
| Cerrada | Resultado, participación y fecha |
| Sin conexión o error | Conserva la selección y ofrece reintentar |
| Almacenamiento lleno | "No pudimos guardar tu voto". Nunca simula éxito |

El ingreso recarga la página **[V]** ([sin sesión][sinsesion]). La selección se guarda en `localStorage` y después se pide confirmar; no se vota automáticamente.

### Vista expandida
- Orden con botones "subir" y "bajar", además de tocar para numerar. Arrastrar es opcional: así funciona con teclado y lector de pantalla.
- Ficha de confianza, detalle de rondas y ayuda.
- "Comentar" es una acción aparte y optativa.

### Crear
1. En el menú de la comunidad, "Crear encuesta".
2. Pregunta, opciones (una por línea), tipo, duración y visibilidad. Valores listos: opción única, 3 días, resultados al votar, cambio permitido.
3. Vista previa y aviso: "Se va a publicar en r/comunidad con tu usuario".
4. Publicar abre el post nuevo.

- Pregunta hasta 300 caracteres; opciones hasta 80 **[S]**. Se rechazan opciones repetidas.
- Desde el primer voto no se editan pregunta, opciones ni reglas. Sí se puede cerrar antes.
- Los menús para moderadores que abren un formulario deben completarse en 10 minutos **[V]** ([menús][menus]).
- **A probar [P]:** qué tan fácil es encontrar el menú en el móvil.

### Textos propuestos

| Lugar | Texto |
|---|---|
| Privacidad | "Guardamos tu voto con tu identificador de Reddit para contar uno por cuenta. No se lo mostramos a nadie, tampoco a quienes moderan. Lo borramos hasta 7 días después del cierre." |
| Resultados | "Refleja a quienes votaron, no a toda la comunidad." |
| Retirar voto | "Vamos a borrar tu voto. Podés volver a votar hasta el cierre." |

Si más adelante cambia el plazo de borrado, estos textos cambian con él.

## 10. Moderación y juego limpio

### Ajustes por comunidad

| Ajuste | Valor inicial |
|---|---|
| Quién puede crear | Moderadores |
| Duración máxima | 14 días |
| Antigüedad mínima para votar | Sin mínimo |
| Karma mínimo en la comunidad | Sin mínimo |
| Encuestas abiertas por persona | 1; sin límite para moderadores |
| Permitir opciones sugeridas (fase 2) | No |

Los requisitos se copian en la encuesta al crearla. Cambiar el ajuste no altera encuestas abiertas.

La API expone la fecha de creación de la cuenta y el karma propio en la comunidad **[V]** ([usuario][usuario], [cliente Reddit][cliente]). No permite saber si alguien está suscripto **[V]** ([acciones de usuario][acciones]): **no se ofrece "solo suscriptores"**.

### Contenido
- La encuesta es un post normal: se puede denunciar, retirar y filtrar con las herramientas de siempre.
- El texto se declara en `userGeneratedContent` y se repite en `textFallback`, que permite el control de AutoModerator y de los filtros de Reddit **[V]** ([texto alternativo][fallback]).
- El texto se muestra siempre como texto, nunca como HTML.
- **Opciones sugeridas (fase 2):** la persona comenta; quien creó o modera la acepta. Si el comentario se borra o se retira, el texto de la opción se elimina y queda "Opción retirada", con sus votos.
- Una opción aceptada tarde compite en desventaja: se admite solo antes del primer voto, o en una etapa previa de propuestas.

### Abuso
- Una cuenta, un voto, garantizado por el servidor.
- Límite de cambios: 10 por minuto por cuenta y encuesta **[S]**.
- Quien modera ve totales de rechazos por motivo, sin nombres.
- **Límite honesto:** los requisitos frenan parte de las cuentas múltiples; no las detectan. La app no analiza dispositivos ni conductas.
- **[P]:** comprobar si una cuenta suspendida en la comunidad puede abrir la app y votar. Si puede, el servidor debe consultar la lista de suspendidos.

### Temas sensibles
Las reglas prohíben inferir opiniones políticas, religión, salud u orientación sexual, y restringen apps que promuevan transacciones en rubros regulados, incluida la política **[V]** ([reglas][reglas]). No queda claro si alcanzan a una encuesta de opinión política **[P]**. Hasta tener respuesta:
- la ayuda pide no usarla para esos temas;
- la ficha y las plantillas no los sugieren;
- no se escanea el contenido: decide la moderación de cada comunidad.

## 11. Privacidad y cumplimiento

| Dato | Para qué | Quién lo ve | Cuándo se borra |
|---|---|---|---|
| Id de usuario y voto | Un voto por cuenta; mostrar "mi voto"; recuento | Solo la propia persona, en la app | Al retirarlo, al borrar el post o hasta 7 días después del cierre |
| Totales | Resultados | Según la encuesta | Al borrar el post |
| Pregunta y opciones | Mostrar la encuesta | Quien ve el post | Al borrar el post |
| Contadores de uso | Mejorar la app | Desarrollador | 90 días |

- [ ] **Post borrado:** `onPostDelete` elimina todas sus claves e índices. El evento puede llegar repetido o desordenado **[V]** ([eventos][eventos]): la limpieza debe tolerarlo.
- [ ] **Post retirado por moderación:** el mismo evento cubre retiros **[V]**. Decidir si se borra enseguida o se bloquea unos días por si se restaura; consultar qué exige Reddit **[P]**.
- [ ] **Cuenta borrada:** hay que eliminar su id **[V]**, pero el catálogo de eventos no incluye uno para cuentas. Se cubre con el vencimiento corto, siempre dentro de los 30 días recomendados. Confirmar que alcanza **[P]**.
- [ ] **Totales:** consultar si pueden conservarse cuando se borra la cuenta de un votante. La regla prohíbe retener datos borrados incluso anonimizados **[V]**; no aclara los conteos **[P]**.
- [ ] **Segunda barrera:** además del vencimiento de la clave, la tarea de limpieza verifica y borra.
- [ ] **Registros:** sin ids, votos ni textos. Solo códigos de error y totales.
- [ ] **Desinstalación:** se pierden los datos de la app **[V]** ([recursos para moderar][modres]). Avisarlo en el README.
- [ ] **Documentos propios:** términos y privacidad específicos. Son obligatorios si la app junta información personal; no se aceptan los de Reddit **[V]** ([reglas][reglas]). La página actual `/privacidad-encuestas` no sirve: describe otro sistema.
- [ ] **Revisión legal** de esos textos. Este plan no la reemplaza.

Aplicar un hash al id no lo vuelve anónimo. No se debe presentar como solución.

## 12. Sincronización opcional con encuesta.top

**Recomendación: no hacerla en el lanzamiento.** Agrega revisión, riesgo y datos fuera de Reddit, sin beneficio claro para quien vota.

| Camino | Viabilidad | Evaluación |
|---|---|---|
| La app llama a `api.encuesta.top` | La política rechaza dominios personales **[V]** ([política][fetch-pol]) | Descartado |
| Pasar los datos por Supabase, Firebase o S3 | Se admiten con excepciones y si Devvit no cubre la necesidad **[V]** | Descartado: sería un rodeo a la política |
| Nuestro servidor consulta a la app (`external endpoints`) | Existe, con **acceso limitado** por formulario **[V]** ([external][external]) | Posible en la fase 4 |
| Exportar totales a mano | No necesita permisos nuevos | **Primera opción**, en la fase 3 |
| De encuesta.top a Reddit | Botón para compartir en Reddit, ya presente en `CompartirModal.vue` | Se mantiene aparte de la app |

### Si se aprueba la vía externa

Datos verificados: token administrado de larga duración en la cabecera `Authorization`, alcance global, ejecución como cuenta de la app, límite de 5 pedidos por segundo y 10 MB por pedido ([external][external]). El token de respuesta única no sirve: exige que la app llame primero a un servidor externo.

1. Ajuste apagado por defecto. Lo activa un moderador, con una explicación clara.
2. Una única ruta de lectura: `/external/results`. Sin escrituras.
3. Entrega solo encuestas **cerradas**, con pregunta, opciones, totales y fechas. Nunca ids, votos individuales ni autor.
4. No se envían encuestas con menos de 20 votos **[S]**.
5. encuesta.top guarda copias en una tabla aparte, con origen visible y sin mezclarlas con votos propios.
6. Si el post desaparece, la copia se borra. Se revisa a diario y, ante la duda, se oculta.
7. El token se guarda en el servidor, se puede revocar y nunca llega al navegador.
8. Documentar la ruta en el README, como pide la guía.

Antes de construirlo, preguntar a Reddit si permite republicar esos totales fuera **[P]**. Si no responde o rechaza el acceso, la app sigue completa.

## 13. Pruebas

`@devvit/test` simula Redis con transacciones, tareas, ajustes y tiempo real, pero el tiempo no avanza y la API de Reddit es parcial (no cubre moderación ni flair) **[V]** ([pruebas][pruebas]). Backend completo solo en la comunidad de prueba, de menos de 200 suscriptores **[V]** ([playtest][playtest]).

### Automáticas
- [ ] 50 primeros votos simultáneos de la misma cuenta: queda uno.
- [ ] Votos simultáneos de 200 cuentas: el recuento coincide.
- [ ] Reintento del mismo voto: responde bien y no suma.
- [ ] Alta, cambio y retiro simultáneos: contadores correctos después del recuento.
- [ ] Falla simulada entre guardar y contar: el cierre corrige.
- [ ] Voto un instante antes y después del cierre.
- [ ] Resultados ocultos: la respuesta no contiene cifras en ningún campo.
- [ ] Sin sesión, sin requisitos o sin permiso: rechazo en cada ruta.
- [ ] Usuario o post falsos en el pedido: se ignoran.
- [ ] Post borrado dos veces: no quedan claves ni índices.
- [ ] Vencimiento: no quedan votos individuales después del plazo.
- [ ] Orden de preferencia: casos conocidos, voto parcial, empates y agotados.
- [ ] Textos con HTML, emojis, caracteres de derecha a izquierda y largo máximo.
- [ ] Redis lleno: error claro, sin éxito falso.
- [ ] `postData` nunca supera 2 KB.

### Manuales

| Dimensión | Casos |
|---|---|
| Plataforma | App de iOS, app de Android, web de escritorio y web móvil |
| Cuenta | Desarrolladora, moderadora, común, nueva y sin sesión |
| Tema y tamaño | Claro, oscuro, 288 px de ancho y texto ampliado |
| Accesibilidad | Teclado, VoiceOver, TalkBack y contraste |
| Feed | Deslizar sobre cada zona de la encuesta, con dedo y con rueda |
| Alternativo | old Reddit muestra pregunta, opciones y aviso |

En pruebas, publicar como usuario solo funciona para el dueño de la app; los demás publican como la app **[V]** ([acciones de usuario][acciones]). El recorrido real se verifica **después** de la aprobación, en una comunidad propia, antes del piloto.

## 14. Publicación

### Requisitos
- Cuenta de Reddit conectada a la plataforma y Node 24.18 o posterior **[V]** ([inicio][inicio]).
- La app no puede apuntar a menores de 13 años **[V]** ([reglas][reglas]).
- País, edad del desarrollador, verificación y antigüedad de la cuenta: **[P]**. Los términos legales no se pudieron leer. El usuario debe revisarlos antes de empezar.

### Pasos
1. [ ] Elegir un nombre libre: 3 a 20 caracteres, minúsculas, números y guiones **[V]** ([configuración][config]). Sin "Reddit", "Snoo" ni el dominio encuesta.top.
2. [ ] Ícono propio, PNG de 1024 × 1024.
3. [ ] README en inglés simple: qué hace, para quién, instalación, uso, ajustes, datos y contacto. Uno vacío o genérico causa rechazo **[V]**.
4. [ ] Publicar términos y privacidad; enlazarlos en la ficha y en la app.
5. [ ] Encuestas de ejemplo en la comunidad de prueba, para quien revisa.
6. [ ] `npx devvit publish`: envía la versión como **no listada**, el valor por defecto **[V]** ([lanzamiento][lanzamiento]).
7. [ ] Verificar la versión aprobada en una comunidad propia.
8. [ ] Piloto. Las comunidades ajenas necesitan la modalidad *Public Limited* (hasta 100, se pide a r/Devvit) o que la app sea pública **[V]**.
9. [ ] `npx devvit publish --public` cuando termine la fase 2.

**Plazos de Reddit [V]:** la guía habla de 1 a 2 días hábiles para la mayoría; las reglas, de cerca de una semana. Una app nueva o que publica como usuario puede tardar más, y hay pausas por feriados. No fijar una fecha pública de lanzamiento.

**Actualizaciones:** cada versión pasa por revisión y **no se instala sola** en todas las comunidades **[V]** ([FAQ][faq]). El servidor debe aceptar datos de versiones anteriores.

**Ante un problema:** pausar la creación con un ajuste, mantener la lectura, avisar a las comunidades y enviar la corrección. Volver a una versión previa solo si entiende los datos actuales.

## 15. Riesgos

| Riesgo | Probabilidad | Impacto | Respuesta |
|---|---|---|---|
| Rechazo en la revisión | Media | Alto | MVP con pocos permisos, consultas previas y README claro |
| Datos de cuentas borradas | Media | Alto | Vencimiento corto, sin historial, consulta a Reddit |
| Uso en temas sensibles | Alta | Alto | Sin cruces ni votos visibles, plazo de borrado corto, moderación |
| Las encuestas nativas mejoran | Media | Alto | Apostar a decisiones: orden, propuestas y ficha de confianza |
| Pocas instalaciones | Alta | Alto | Validar con moderadores en la fase 0; no avanzar sin interés |
| Cuentas múltiples | Alta | Medio | Requisitos opcionales y textos honestos |
| Encuesta viral | Baja | Medio | Sin transacciones por voto, caché y recuento por lotes |
| Cambio de reglas o API | Media | Medio | Revisar el registro de cambios en cada versión |
| Diferencias entre iOS, Android y web | Media | Medio | Prototipo y pruebas en las tres |
| Dependencia total de Reddit | Alta | Medio | Exportar totales; separar el dominio de la plataforma |

Las probabilidades son una valoración propia, sin datos históricos.

## 16. Métricas

Todas son agregadas, sin seguir personas. Los valores son **propuestas para el piloto**, no referencias del mercado; se ajustan con los primeros datos.

| Métrica | Cómo se calcula | Meta inicial |
|---|---|---|
| Diferencia de recuento | Contadores frente a recuento final | 0 en resultados publicados |
| Errores al votar | Fallos del servidor / intentos | < 0,5 % |
| Carga en el feed | Prueba con móvil simulado | < 1 s |
| Participación | Votantes / vistas con sesión | Medir primero |
| Comunidades activas | Al menos 2 encuestas en 30 días | 3 de 5 en el piloto |
| Repetición | Comunidades que crean una segunda encuesta | Medir primero |
| Uso de lo diferencial | Encuestas con orden, múltiple o resultados ocultos | > 30 % |
| Borrado a tiempo | Encuestas limpiadas dentro del plazo | 100 % |

Devvit ofrece un panel con actividad y separa usuarios con y sin sesión **[V]** ([sin sesión][sinsesion]). Falta comprobar si sirve para calcular la participación **[P]**.

**Señal para frenar:** si después del piloto menos de 2 comunidades crean una segunda encuesta, revisar la propuesta antes de seguir con la fase 3.

## 17. Decisiones para el usuario

| # | Decisión | Recomendación |
|---|---|---|
| 1 | ¿Decisiones comunitarias o juego diario? | Decisiones comunitarias |
| 2 | ¿Marca propia o "Encuesta.top"? | Marca propia, sin dominio: evita parecer promoción externa |
| 3 | ¿Qué cuenta de Reddit será la dueña? | Una del proyecto, con acceso compartido seguro y no personal |
| 4 | ¿Idioma principal? | Inglés para README y ficha; app en español e inglés |
| 5 | ¿Quién crea encuestas al instalar? | Solo moderadores |
| 6 | ¿Cuánto se conservan los votos individuales? | 7 días después del cierre |
| 7 | ¿Repositorio separado? | Sí |
| 8 | ¿Lanzar con o sin orden de preferencia? | Piloto sin él; listado público con él |
| 9 | ¿Sincronizar con encuesta.top? | No por ahora; exportación manual en la fase 3 |
| 10 | ¿Dónde alojar términos y privacidad, y quién los revisa? | Página neutra, sin promoción de la web, con revisión legal |
| 11 | ¿Buscar ingresos? | No al inicio. Los términos de Reddit Developer Funds no se pudieron leer |
| 12 | ¿Quién responde reportes y soporte? | Definir una persona y un contacto antes de publicar |

**Para empezar alcanza con las decisiones 1, 3 y 7.** La 2 y la 10 bloquean el envío a revisión.

## 18. Sin verificar

Las herramientas usadas no pueden acceder a los sitios de Reddit y no se intentó evitar ese bloqueo. Lo que sigue lo debe revisar una persona:

**Lectura manual**
- [ ] [Developer Terms](https://redditinc.com/policies/developer-terms) y [Data Protection Addendum](https://www.redditinc.com/policies/developer-dpa): elegibilidad, países, edad y obligaciones sobre datos.
- [ ] Límites actuales de las encuestas nativas.
- [ ] Directorio de apps: competidores, nombres ocupados y reseñas.
- [ ] Condiciones de Reddit Developer Funds.

**Consultas para r/Devvit**
1. ¿Se pueden conservar los totales cuando un votante borra su cuenta?
2. Sin evento de cuenta borrada, ¿alcanza con borrar los votos antes de los 30 días?
3. ¿Se permiten encuestas de opinión sobre política, religión o salud?
4. Una encuesta recurrente con texto escrito por un moderador, ¿puede publicarla la cuenta de la app?
5. ¿Qué exige el retiro de un post por moderación, si luego puede restaurarse?
6. ¿Se puede publicar fuera de Reddit un total sin datos personales?

**Pruebas técnicas**
- [ ] Atomicidad real de `hSetNX` y de `set` con `nx`.
- [ ] Vencimiento de hashes grandes y duración del recuento por lotes.
- [ ] Acceso de cuentas suspendidas en la comunidad.
- [ ] Detección del idioma dentro de la app.
- [ ] Menú y formularios en iOS y Android.
- [ ] Qué datos de Redis puede ver el desarrollador. De eso depende el texto de privacidad.

[reglas]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/devvit_rules.md
[fetch]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/http-fetch.mdx
[fetch-pol]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/http-fetch-policy.md
[external]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/external-endpoints.mdx
[acciones]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/userActions.mdx
[redis]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/redis.mdx
[scroll]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/guides/best-practices/scroll-traps.mdx
[web]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/devvit-web/devvit_web_overview.mdx
[config]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/devvit-web/devvit_web_configuration.md
[medios]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/media-uploads.mdx
[faq]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/guides/faq.mdx
[inicio]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/quickstart/quickstart.md
[cambios]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/changelog.md
[postdata]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/post-data.mdx
[sinsesion]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/guides/logged-out-users.mdx
[scheduler]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/scheduler.mdx
[posts]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/creating_custom_post.md
[vistas]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/launch_screen_and_entry_points/view_modes_entry_points.md
[menus]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/client/menu-actions.mdx
[fallback]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/text_fallback.mdx
[eventos]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/capabilities/server/trigger-events.mdx
[usuario]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/api/redditapi/models/classes/User.md
[cliente]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/api/redditapi/RedditClient/classes/RedditClient.md
[modres]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/guides/best-practices/mod_resources.md
[pruebas]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/guides/tools/devvit_test.mdx
[playtest]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/guides/tools/playtest.md
[lanzamiento]: https://github.com/reddit/devvit-docs/blob/48e02fc446fecdabe11d841b7a2202907202b27c/docs/guides/launch/launch-guide.md
[postpone]: https://developers.postpone.app/scheduling-posts/platforms/reddit
[vmt]: https://github.com/TwosHusbandS/Voting-Management-Tool
[rtr]: https://github.com/afei8732-hub/read-the-room-devvit
[ppd]: https://github.com/MSAbhishek22/pollpulse-daily
[sides]: https://github.com/vl4dt/sides
