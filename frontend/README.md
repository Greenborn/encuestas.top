# Encuestas.top - Frontend

Frontend de la miniaplicación de encuestas públicas desarrollado con Vue 3, Bootstrap 5 y Vite.

## 🚀 Características

- ✅ Vue 3 con Composition API
- ✅ Bootstrap 5 para diseño responsivo
- ✅ Vue Router con hash mode
- ✅ Axios para consumo de API REST
- ✅ Chart.js para visualización de resultados
- ✅ Integración con SSO de Google

## 📋 Requisitos

- Node.js >= 22
- npm o yarn

## 🔧 Instalación

1. Instalar dependencias:

```bash
npm install
```

2. Copiar el archivo de configuración:

```bash
cp .env.example .env
```

3. Configurar las variables de entorno en `.env`:

```env
VITE_API_BASE_URL=http://localhost:3000/api
VITE_URL_SSO_SERVICE=https://auth.greenborn.com.ar
VITE_SOCIAL_URL=https://social.encuesta.top   # en local: http://localhost:3002
VITE_CORREO_DENUNCIAS=luciano.n.vega@gmail.com   # opcional; correo del enlace "Denunciar esta encuesta"
VITE_SGI_API_URL=https://admin.api.greenborn.com.ar   # reporte contextual (sin /api); vacío = no se monta
```

## 🏃 Desarrollo

Iniciar servidor de desarrollo:

```bash
npm run dev
```

La aplicación estará disponible en `http://localhost:5177`

## 🏗️ Compilación

Para crear una versión de producción:

```bash
npm run build
```

Los archivos compilados estarán en la carpeta `dist/`

## 🔄 Versión y actualización automática

- La versión vive en `package.json` y se muestra en el footer (`vX.Y.Z`, `src/App.vue`).
- `npm run build` ejecuta antes `scripts/generate-version.js`, que escribe `public/version.json` (`{ version, buildTime }`, ignorado por git).
- PWA con `@greenborn/vue-greenborn-pwa` (`vite.config.js`, service worker en `src/sw.js`, íconos `public/pwa-*.png`). El SW usa modo `prompt`.
- `src/composables/useVersion.js` usa `useAutoUpdatePwa` (`@greenborn/vue-greenborn-sso-front` >= 1.9.0): consulta `/version.json` cada 5 minutos y al volver a la pestaña. Si difiere de la versión del bundle, `src/components/UpdateBanner.vue` muestra "Hay una nueva versión disponible" con el botón "Actualizar ahora" (activa el SW nuevo y recarga con `?v=`).
- Servidor: `index.html`, `sw.js` y `version.json` deben servirse con `Cache-Control: no-store`; `/assets/` con `immutable`.
- Bump en el despliegue: `deploy/deploy.sh` sube +0.0.1 (patch) en `frontend`, `backend` y `social_links`, commitea y pushea antes de desplegar. No hay que subir la versión a mano.

## 👀 Vista Previa de Producción

Para previsualizar la versión compilada:

```bash
npm run preview
```

## 📁 Estructura del Proyecto

```
frontend/src/
├── assets/       # Estilos, íconos
├── components/   # Componentes (layout/ y ui/ incluidos)
├── composables/  # useEncuestas, useDebounce
├── config/       # axios.js
├── router/
├── services/     # Llamadas a la API
├── session/      # SSO e identidad sin cuenta
├── utils/        # helpers, errores, contacto, uuid
└── views/
```

Los colores se definen como variables CSS en `assets/styles/main.css`.

## 🐞 Reporte contextual

La app monta `@greenborn/vue-greenborn-reporte-contextual` (con `ModalContainer`) en `src/App.vue`, con el slug `aplicacion_de_encuesta_encuestatop` (proyecto de Redmine ya vinculado en el SGI). `Alt` + clic derecho sobre un elemento, o mantener `d` y hacer clic izquierdo, abre el formulario de nota de desarrollo. Si `VITE_SGI_API_URL` está vacío, el reporte no se monta.

## 🛣️ Rutas

- `/` - Inicio
- `/encuestas` - Encuestas públicas
- `/mis-encuestas` - Encuestas propias (cuenta o navegador)
- `/encuestas/nueva` - Crear encuesta
- `/encuestas/:id` y `/encuestas/:id/resultados` - Detalle y resultados
- `/encuestas/:id/invitaciones` - Enlaces de invitación (solo el dueño)
- `/privacidad-encuestas`, `/cookies` - Información legal
- `/mi-perfil`, `/registro-requerido`, `/login-redirect`, `/login`, `/restringida` - Sesión

## 🔐 Autenticación

SSO de Google mediante `@greenborn/vue-greenborn-sso-front`, configurado en `src/session/sso.js`:
- URL de ingreso: `<VITE_URL_SSO_SERVICE>/auth/google`
- La sesión usa un token Bearer

## 💾 Almacenamiento en el navegador

El inventario de claves y cookies está en `src/views/Cookies.vue`; actualizarlo si cambia lo que se guarda.

## 🙈 Encuestas sin cuenta

Cada encuesta tiene un modo: `google`, `anonima` o `invitacion` ("Con Google", "Sin cuenta", "Por invitación"). En las de invitación, cada enlace permite un voto. En las anónimas se crea y se vota sin ingresar, con un voto por navegador y resultados orientativos. `src/session/anonimo.js` guarda el token; `axios.js` lo envía en `X-Anon-Token` y lo pide de nuevo ante `ANON_REQUIRED`. Si el backend tiene `ANON_ENABLED=false`, la interfaz ofrece ingresar con Google. El detalle de cada encuesta incluye un enlace `mailto` de denuncia (correo en `src/utils/contacto.js`).

## 📦 Dependencias Principales

- **vue**: Framework JavaScript reactivo
- **vue-router**: Enrutamiento para Vue
- **axios**: Cliente HTTP
- **bootstrap**: Framework CSS
- **chart.js**: Gráficos interactivos
- **html2canvas**: Captura de pantalla para compartir

## 🔄 Integración con Backend

El frontend consume los siguientes endpoints del backend:

### Encuestas
- `GET /api/encuestas` - Listar encuestas
- `POST /api/encuestas` - Crear encuesta
- `GET /api/encuestas/:id` - Obtener detalle
- `DELETE /api/encuestas/:id` - Eliminar encuesta

### Opciones
- `GET /api/encuestas/:id/opciones` - Listar opciones
- `POST /api/encuestas/:id/opciones` - Agregar opción

### Votos
- `POST /api/encuestas/:id/votar` - Votar
- `GET /api/encuestas/:id/resultados` - Obtener resultados

## 🌐 Compatibilidad

- Chrome/Edge (últimas 2 versiones)
- Firefox (últimas 2 versiones)
- Safari (últimas 2 versiones)
- Diseño responsivo para móviles, tablets y desktop

## 📝 Notas de Desarrollo

- Se usa Composition API con `<script setup>`
- Vue Router configurado con hash mode (`#`)
- Todos los componentes son responsivos
- El menú móvil se cierra automáticamente al seleccionar una opción
- Rate limiting manejado por el backend
- Validación de formularios en cliente y servidor

## 🤝 Contribución

Para contribuir al proyecto:

1. Crear una rama feature: `git checkout -b feature/nueva-funcionalidad`
2. Hacer commit de los cambios: `git commit -m 'Agregar nueva funcionalidad'`
3. Push a la rama: `git push origin feature/nueva-funcionalidad`
4. Crear un Pull Request

## 📄 Licencia

Este proyecto es propiedad de Greenborn.

---

Desarrollado con ❤️ por Greenborn - 2025

## 🧪 Tests e2e

Playwright (solo chromium), con la API simulada por `page.route`: no usan el backend, el SSO ni producción.

```bash
npm run test:e2e
```

Levanta `npm run dev` (puerto 5177) o reutiliza el que ya esté corriendo. Cubre: home y lista, ruta inexistente, modal de votar (abrir/cancelar), confirmación de voto (confirmar y cancelar), cierre con la X de "Confirmá tu voto" (cancela el voto pendiente), compartir y cancelar la eliminación.
