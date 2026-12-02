# Plan de rediseño de la interfaz — Encuesta.top

Objetivo: una interfaz más profesional, sobria y amable. Solo `frontend/`; no se toca backend, SSO ni contratos de API.

## Decisiones aprobadas
- Se mantiene celeste y azul, en tonos sobrios.
- Titular de portada: **¿Vos qué opinás?** (reemplaza "Votá y Polemizá").
- Nombre único visible: **Encuesta.top**. Seguimos con Vue 3 + Bootstrap 5.

## Reglas comunes (todos los puntos)
- Sin emojis en la UI: íconos de `lucide-vue-next`. Redes: SVG de `src/assets/icons/`.
- Sin degradados, text-shadow, elevaciones al hover ni animaciones en bucle. Respetar `prefers-reduced-motion`.
- Usar tokens CSS; no hex sueltos en componentes (salvo el color elegido para una opción). No redefinir `.btn-*` ni modales en `scoped`.
- El color de opción nunca se usa para texto: texto oscuro + punto/barra de color.
- Español rioplatense con voseo, claro y cálido, sin exageraciones. Mayúscula solo inicial ("Crear encuesta"). No inventar cifras, testimonios ni funciones.
- "1 voto" / "N votos"; porcentajes sin decimales innecesarios y con coma decimal.
- Contraste AA, foco visible, HTML semántico, botones/enlaces reales, objetivos táctiles de 44px, sin scroll horizontal a 360px.
- Conservar el flujo de sesión, las claves de localStorage, rutas y payloads.
- Cada agente edita SOLO sus archivos. Si necesita otro, lo informa. No hacer commits, no matar procesos, no publicar, no llamar a la API de producción para escribir. `npm run build` escribe en dist (compartido): usar `npx vite build --outDir <scratchpad>/build-puntoN --emptyOutDir`.
- Leer el archivo completo antes de editar. Borrar CSS e imports muertos.

## Punto 1 — Base (bloquea al resto)
Archivos: `package.json`, `package-lock.json`, `index.html`, `src/main.js`, `src/assets/styles/main.css`, `src/utils/helpers.js`, `src/components/ui/*`, `src/composables/useDebounce.js`.
- [x] Instalar `@fontsource-variable/figtree` y `lucide-vue-next`; cargar la fuente en main.js.
- [x] Tokens (mapear también las variables de Bootstrap):
  `--c-bg #FBFAF7`, `--c-surface #FFFFFF`, `--c-ink #14213D`, `--c-ink-2 #52607A`, `--c-border #E3E6EC`, `--c-primary #1F4FA3`, `--c-primary-hover #183F84`, `--c-accent #74ACDF`, `--c-accent-soft #EAF3FB`, `--c-success`/`--c-danger`/`--c-warning` y `-soft`, `--radius-sm 8px`, `--radius 12px`, `--radius-lg 16px`, `--shadow-sm`, `--shadow-lg`.
- [x] Botones, formularios, alertas, badges, foco y tipografía globales.
- [x] `BaseModal.vue`: props `title`, `size` ('sm'|'md'|'lg'), `busy`; emite `close`; slots default y `footer`; Teleport, role=dialog, aria-modal, Escape, clic afuera, trampa y devolución de foco, bloqueo de scroll y apilado correcto de dos modales. Con `busy` no se cierra. Evitar colisión con las clases `.modal-*` de Bootstrap.
- [x] `StatusBadge.vue`: prop `expired`; "Abierta" / "Finalizada" (gris).
- [x] `EmptyState.vue`: props `title`, `text`; slots `icon` y default (acciones). `LoadingState.vue`: prop `text`.
- [x] `ResultBar.vue`: props `label`, `color`, `votes`, `percent`, `highlight`; barra accesible.
- [x] helpers: conservar los existentes; agregar `formatDateShort`, `formatVotos(n)`, `formatPercent(n)`, `textoCierre(fecha)` ("Cierra el…"/"Cerró el…"), `parseResultados(raw)` (string u objeto), `OPTION_COLORS` distintos y `nextColor(usados)`.
- [x] `useDebounce.js`: `useDebouncedRef(source, 350)` con limpieza.
- [x] index.html: título y metadatos con Encuesta.top, descripción con voseo, es_AR, theme-color.

## Punto 2 — Menú, pie e inicio
Archivos: `src/App.vue`, `src/components/layout/NavBar.vue`, `src/views/Home.vue`, `src/router/index.js` (solo títulos), borrar `src/views/EncuestasListaHome.vue`.
- [x] Menú sobrio con router-link y estado activo; corregir el cierre móvil (no depender de `window.bootstrap`). Conservar eventos de sesión.
- [x] Portada clara: titular, bajada, dos acciones y una encuesta ilustrativa, rotulada "Ejemplo".
- [x] Inmediatamente después `<EncuestasExplorer compact />` (del punto 3), luego tres pasos, privacidad (mismo significado que hoy) y llamado a crear. Un solo h1.
- [x] Pie con año dinámico, legales y crédito de Greenborn.

## Punto 3 — Lista y tarjetas
Archivos: `src/views/EncuestasLista.vue`, `src/components/EncuestaCard.vue`, `src/components/EncuestasExplorer.vue` (nuevo), `src/composables/useEncuestas.js` (nuevo).
- [x] `EncuestasExplorer`: prop `compact` (título h2, sin paginación, hasta 6 y enlace "Ver todas"; si no, h1, paginación y "Crear encuesta"). Incluye buscador y VotarModal (props `encuesta`; emite `close`, `voto-exitoso`).
- [x] Búsqueda con espera de 350ms, sin peticiones dobles ni respuestas viejas que pisen a las nuevas.
- [x] Tarjeta con 3 opciones más votadas, "+N más", sin scroll interno; corregir el error de barras vacías.
- [x] Estados de carga, error, vacío y sin resultados.

## Punto 4 — Detalle y resultados
Archivos: `src/views/EncuestaDetalle.vue`, `src/components/GraficoResultados.vue`.
- [x] Cabecera clara, estado y cierre; mensajes amables según pueda votar, ya haya votado o esté cerrada.
- [x] Barras ordenadas de mayor a menor como vista principal; torta opcional. En torta, omitir opciones sin votos. Estado sin votos.
- [x] Si falla el voto pendiente: mensaje visible y opción de reintentar (sin reintentar indefinidamente un rechazo definitivo). Agradecimiento al votar.
- [x] GraficoResultados mantiene props `resultados`, `opciones`; agregar `exportable` (default true) que oculta los controles con false. Descarga funcional, destruir Chart al desmontar.

## Punto 5 — Votar y compartir
Archivos: `src/components/VotarModal.vue`, `src/components/ConfirmarVotoModal.vue`, `src/components/CompartirModal.vue`.
- [x] Usar BaseModal. Mantener props, eventos y slot `grafico` actuales.
- [x] Opciones como radios nativos. Si falla el voto, conservar opciones y selección; distinguir error de carga (con reintento).
- [x] Cancelar la confirmación vuelve a la selección. Quitar console.log y alert; evitar doble envío.
- [ ] Logos en redes, aviso si falla copiar o generar la imagen. (logos y aviso de imagen no verificados con fallo forzado; usa PNG/WebP oficiales, los SVG del repo son aproximados)

## Punto 6 — Crear, registro y perfil
Archivos: `src/views/EncuestaCrear.vue`, `src/session/components/*.vue`.
- [x] Formulario real con submit, labels, errores asociados, foco en el primer error, colores no repetidos, keys estables y sin alert. Conservar payload y límites.
- [x] "Ingresá para participar", sobrio, con Google y legales.
- [x] Perfil útil solo con datos disponibles, sin mostrar email/nombre. Pantalla de redirección acorde.

## Punto 7 — Integración y revisión
- [x] Build completo; búsqueda de emojis, degradados, hex sueltos, tuteo, imports muertos y "Encuestas.top".
- [x] Capturas a 360, 768 y 1280 con API simulada: todas las pantallas y modales.
- [x] Teclado y flujos de voto con y sin sesión; corregir lo detectado.

## Orden
Punto 1 → puntos 2 a 6 en paralelo → punto 7.
