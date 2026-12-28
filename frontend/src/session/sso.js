// Configuración SSO única de la app, sobre @greenborn/vue-greenborn-sso-front.
// Las claves de localStorage replican las de la versión previa (prefijo app_encuestas_)
// para no invalidar sesiones existentes.
import { createSsoClient } from '@greenborn/vue-greenborn-sso-front'

const SSO_BASE_URL = import.meta.env.VITE_URL_SSO_SERVICE || 'https://auth.greenborn.com.ar'

export const ssoConfig = {
  ssoBaseUrl: SSO_BASE_URL,
  ssoRedirect: '/#/login-redirect', // router con hash history
  // Segunda app del SSO (privacy 'all_info'): se usa solo cuando la persona acepta compartir sus datos
  ssoRedirectDatos: '/#/login-redirect-datos',
  storagePrefix: 'app_encuestas_',
  keyMap: {
    token: 'app_encuestas_bearer_token',
    user: 'app_encuestas_user',
    uniqueId: 'app_encuestas_unique_id',
    redirectUrl: 'encuestas_top_return_url',
  },
}

const baseClient = createSsoClient(ssoConfig)

// Privacidad: el paquete guarda el usuario completo (incluye email y name) en localStorage.
// La app anterior guardaba solo datos mínimos, así que se eliminan esos campos después de
// cada escritura que haga el paquete. El SsoCallback (que usa el cliente interno del
// paquete) también escribe, por eso se llama además desde router/index.js (afterEach).
export function limpiarDatosPersonales() {
  try {
    const clave = ssoConfig.keyMap.user
    const raw = localStorage.getItem(clave)
    if (!raw) return
    const usuario = JSON.parse(raw)
    if (usuario && typeof usuario === 'object' && ('email' in usuario || 'name' in usuario)) {
      delete usuario.email
      delete usuario.name
      localStorage.setItem(clave, JSON.stringify(usuario))
    }
  } catch {
    // localStorage no disponible o valor no JSON: nada que limpiar
  }
}

// Cliente SSO de la app. Se envuelven handleCallback y fetchMe para filtrar el usuario
// que escriben. verifySession NO se usa (ni al iniciar ni periódicamente): el paquete borra
// la sesión ante cualquier fallo, incluido 429 o error de red.
export const ssoClient = {
  ...baseClient,
  async handleCallback(...args) {
    const resultado = await baseClient.handleCallback(...args)
    limpiarDatosPersonales()
    return resultado
  },
  async fetchMe(...args) {
    const resultado = await baseClient.fetchMe(...args)
    limpiarDatosPersonales()
    return resultado
  },
}

limpiarDatosPersonales()

// URL de login con Google. Se construye aquí (y no con ssoClient.login())
// porque el login del paquete guarda la URL absoluta como redirección y
// la app necesita rutas relativas del router con hash.
export function getSSOLoginUrl({ conDatos = false } = {}) {
  const params = new URLSearchParams({
    url_redireccion_app: window.location.origin + (conDatos ? ssoConfig.ssoRedirectDatos : ssoConfig.ssoRedirect),
    unique_id: ssoClient.getUniqueId(),
  })
  return `${SSO_BASE_URL}/auth/google?${params.toString()}`
}

export function isAuthenticated() {
  return ssoClient.isSSOSession()
}

export function getSessionData() {
  const usuario = ssoClient.getUser()
  return {
    usuario_id: usuario?.id ?? usuario?.usuario_id ?? null,
    token: ssoClient.getToken(),
    uniqueId: ssoClient.getUniqueId(),
    usuario,
  }
}

// Cierra sesión en el SSO y avisa a la UI (NavBar escucha este evento)
export async function logout() {
  await ssoClient.logout()
  window.dispatchEvent(new Event('app_encuestas_logout'))
}
