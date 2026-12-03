import axios from 'axios'
import { ssoClient } from '../session/sso'
import { leerToken } from '../session/anonimo'

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api',
  headers: {
    'Content-Type': 'application/json'
  },
  withCredentials: true
})

function esUrlDeLaApi(config) {
  const url = config.url || ''
  if (!/^(https?:)?\/\//i.test(url)) return true // relativa: va a baseURL
  const base = config.baseURL || apiClient.defaults.baseURL || ''
  return !!base && url.startsWith(base)
}

// Token SSO y unique_id en cada request (el paquete no cubre interceptores de axios)
apiClient.interceptors.request.use(
  (config) => {
    const token = ssoClient.getToken()
    if (token) {
      config.headers = config.headers || {}
      config.headers.Authorization = `Bearer ${token}`
    }
    if (!config.params) config.params = {}
    config.params.unique_id = ssoClient.getUniqueId()
    // Identidad anónima: solo hacia la API propia, nunca a otros dominios
    if (!config.skipAnonHeader && esUrlDeLaApi(config)) {
      const anon = leerToken()
      if (anon) {
        config.headers = config.headers || {}
        config.headers['X-Anon-Token'] = anon
      }
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Interceptor para manejar respuestas
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expirado o inválido: limpiar sesión global y disparar evento
      ssoClient.clearSession()
      window.dispatchEvent(new Event('app_encuestas_logout'))
    }
    return Promise.reject(error)
  }
)

export default apiClient
