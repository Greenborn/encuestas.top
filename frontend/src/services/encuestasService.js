import apiClient from '@/config/axios'
import { escribirComoAnonimo } from '@/services/anonimoService'
import { isAuthenticated } from '@/session/sso'
import { codigoError } from '@/utils/errores'

/**
 * Servicio para gestión de encuestas
 */
export default {
  /**
   * Obtener lista de encuestas públicas
   */
  async getEncuestas({ page = 1, limit = 10, search } = {}) {
    const params = {};
    if (page) params.page = page;
    if (limit) params.limit = limit;
    if (search) params.search = search;
    const response = await apiClient.get('/encuestas', { params });
    return response.data;
  },

  /**
   * Obtener detalle de una encuesta
   */
  async getEncuesta(id) {
    const response = await apiClient.get(`/encuestas/${id}`)
    return response.data
  },

  /**
   * Crear nueva encuesta
   */
  async crearEncuesta(data, { anonimo = false } = {}) {
    const enviar = () => apiClient.post('/encuestas', data)
    const response = anonimo ? await escribirComoAnonimo(enviar) : await enviar()
    return response.data
  },

  /**
   * Eliminar encuesta (solo propietario)
   */
  async eliminarEncuesta(id, { anonimo = false } = {}) {
    const enviar = () => apiClient.delete(`/encuestas/${id}`)
    let response
    if (!anonimo) {
      response = await enviar()
    } else {
      try {
        response = await escribirComoAnonimo(enviar)
      } catch (err) {
        // Dueño con cuenta en una encuesta sin cuenta: si no hay identidad anónima, se intenta con la sesión
        const c = codigoError(err)
        if (isAuthenticated() && (c === 'ANON_DISABLED' || c === 'ANON_STORAGE_BLOCKED')) response = await enviar()
        else throw err
      }
    }
    return response.data
  },

  /**
   * Obtener opciones de una encuesta
   */
  async getOpciones(idEncuesta) {
    const response = await apiClient.get(`/encuestas/${idEncuesta}/opciones`)
    return response.data
  },

  /**
   * Agregar opción a una encuesta
   */
  async agregarOpcion(idEncuesta, data) {
    const response = await apiClient.post(`/encuestas/${idEncuesta}/opciones`, data)
    return response.data
  },

  /**
   * Votar por una opción
   */
  async votar(idEncuesta, data, { anonimo = false } = {}) {
    const enviar = () => apiClient.post(`/encuestas/${idEncuesta}/votar`, data)
    const response = anonimo ? await escribirComoAnonimo(enviar) : await enviar()
    return response.data
  },

  /**
   * Obtener resultados de una encuesta
   */
  async getResultados(idEncuesta) {
    const response = await apiClient.get(`/encuestas/${idEncuesta}/resultados`)
    return response.data
  }
}
