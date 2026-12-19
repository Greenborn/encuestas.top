import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { installSso } from '@greenborn/vue-greenborn-sso-front'

// Importar Bootstrap CSS y JS
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap/dist/js/bootstrap.bundle.min.js'

import '@fontsource-variable/figtree'

// Importar estilos personalizados
import './assets/styles/main.css'

import { useRegisterSW } from 'virtual:pwa-register/vue'
import { autoUpdate } from './composables/useVersion'
import { ssoConfig, ssoClient } from './session/sso'

// Inicializar unique_id al cargar la aplicación
ssoClient.getUniqueId()

const app = createApp(App)
installSso(app, ssoConfig)

// No se verifica la sesión contra el SSO en background (ni al iniciar ni cada 5 min):
// el paquete borra la sesión ante cualquier fallo (429, error de red, etc.).
// La validez se comprueba cuando la API responde 401 (ver config/axios.js).

app.use(router)

// SW en modo 'prompt': el aviso lo muestra UpdateBanner; la recarga siempre pasa por autoUpdate (con ?v=).
useRegisterSW({
  immediate: true,
  onNeedRefresh() {
    autoUpdate.marcarActualizacionDisponible()
  },
  onNeedReload() {
    autoUpdate.recargar()
  },
})
autoUpdate.iniciarPolling()

app.mount('#app')
