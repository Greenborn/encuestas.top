import apiClient from '@/config/axios'
import { escribirComoAnonimo } from '@/services/anonimoService'
import { isAuthenticated } from '@/session/sso'
import { codigoError } from '@/utils/errores'

const TAMANIO_FRAGMENTO = 256 * 1024

/**
 * Servicio para gestión de encuestas
 */
export default {
  /**
   * Obtener lista de encuestas públicas
   */
  async getEncuestas({ page = 1, limit = 10, search, mias } = {}) {
    const params = {};
    if (page) params.page = page;
    if (limit) params.limit = limit;
    if (search) params.search = search;
    if (mias) params.mias = 1;
    const response = await apiClient.get('/encuestas', { params });
    return response.data;
  },

  /**
   * Obtener detalle de una encuesta
   */
  async getEncuesta(id, { invitacion } = {}) {
    const config = invitacion ? { headers: { 'X-Invitacion': invitacion } } : undefined
    const response = await apiClient.get(`/encuestas/${id}`, config)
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

  /** Límite de un voto por IP (solo propietario) */
  async configurarVotoPorIp(id, activo, { anonimo = false } = {}) {
    const enviar = () => apiClient.put(`/encuestas/${id}/voto-por-ip`, { activo })
    const response = anonimo ? await escribirComoAnonimo(enviar) : await enviar()
    return response.data
  },

  /**
   * Invitaciones de una encuesta (solo propietario)
   */
  async getInvitaciones(id) {
    const pedir = () => apiClient.get(`/encuestas/${id}/invitaciones`)
    try {
      return (await pedir()).data
    } catch (err) {
      if (codigoError(err) !== 'ANON_REQUIRED') throw err
      return (await escribirComoAnonimo(pedir)).data
    }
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
   * Subir o reemplazar la portada (solo encuestas propias creadas con Google)
   */
  async subirPortada(id, imagen, alAvanzar = () => {}) {
    const base = `/encuestas/${id}/portada/subidas`
    const { subida } = (await apiClient.post(base, { total: imagen.size })).data.data
    let posicion = 0
    let fallos = 0
    for (;;) {
      const fragmento = imagen.slice(posicion, posicion + TAMANIO_FRAGMENTO)
      try {
        const { data } = (await apiClient.put(`${base}/${subida}`, fragmento, {
          params: { posicion },
          headers: { 'Content-Type': 'application/octet-stream' },
          onUploadProgress: (e) => alAvanzar(Math.min(100, Math.round((posicion + e.loaded) * 100 / imagen.size)))
        })).data
        if (data.portada) return data
        posicion = data.recibido
        fallos = 0
        alAvanzar(Math.round(posicion * 100 / imagen.size))
      } catch (err) {
        // Se reintenta el fragmento ante cortes de red o errores pasajeros
        const status = err?.response?.status
        if (++fallos > 3 || (status && status < 500 && status !== 409)) throw err
        posicion = err?.response?.data?.data?.recibido ?? posicion
        await new Promise((r) => setTimeout(r, fallos * 1000))
      }
    }
  },

  /** Encuadre en proporciones (0 a 1) de la portada indicada */
  async guardarRecorte(id, portada, recorte) {
    const response = await apiClient.put(`/encuestas/${id}/portada/recorte`, { portada, ...recorte })
    return response.data
  },

  async eliminarPortada(id) {
    const response = await apiClient.delete(`/encuestas/${id}/portada`)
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
