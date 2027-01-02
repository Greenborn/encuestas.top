// Configuración SSO única de la app, sobre @greenborn/vue-greenborn-sso-front.
// Las claves de localStorage replican las de la versión previa (prefijo app_encuestas_)
// para no invalidar sesiones existentes.
import { createSsoClient, resolveStorageKeys } from '@greenborn/vue-greenborn-sso-front'

const SSO_BASE_URL = import.meta.env.VITE_URL_SSO_SERVICE || 'https://auth.greenborn.com.ar'

export const ssoConfig = {
  ssoBaseUrl: SSO_BASE_URL,
  ssoRedirect: '/#/login-redirect', // router con hash history
  // Segunda app del SSO (privacy 'all_info'): solo para moderadores designados por correo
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
// cada escritura que haga el paquete; se llama además desde router/index.js (afterEach).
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

// Canjea el token temporal (de un solo uso). Reemplaza al handleCallback del paquete
// porque el del paquete (1.10.1 ya envía unique_id) guarda el usuario completo, con email y name.
async function canjearTokenTemporal(token, uniqueId) {
  if (baseClient.getUniqueId() !== uniqueId) throw new Error('Unique ID no coincide')

  const response = await fetch(`${SSO_BASE_URL.replace(/\/+$/, '')}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, unique_id: uniqueId }),
  })
  const datos = response.ok ? (await response.json())?.data : null
  if (!datos?.bearer_token) throw new Error(`Error al obtener bearer token (${response.status})`)

  const claves = resolveStorageKeys(ssoConfig)
  const { email, name, ...usuario } = datos.user || {}
  localStorage.setItem(claves.token, datos.bearer_token)
  localStorage.setItem(claves.origin, 'sso')
  localStorage.setItem(claves.user, JSON.stringify(usuario))
}

// Cliente SSO de la app. Se envuelve fetchMe para filtrar el usuario
// que escribe. verifySession NO se usa (ni al iniciar ni periódicamente): el paquete borra
// la sesión ante cualquier fallo, incluido 429 o error de red.
export const ssoClient = {
  ...baseClient,
  handleCallback: canjearTokenTemporal,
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
