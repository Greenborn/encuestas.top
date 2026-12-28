import apiClient from '@/config/axios'
import { escribirComoAnonimo } from '@/services/anonimoService'
import { codigoError } from '@/utils/errores'

// El creador puede no tener cuenta: en ese caso hace falta su identidad anónima
const comoCreador = async (enviar) => {
  try {
    return (await enviar()).data
  } catch (err) {
    if (codigoError(err) !== 'ANON_REQUIRED') throw err
    return (await escribirComoAnonimo(enviar)).data
  }
}

export default {
  /** Proponer una opción en una encuesta ajena (requiere cuenta de Google) */
  async sumar(id, datos, { invitacion } = {}) {
    const config = invitacion ? { headers: { 'X-Invitacion': invitacion } } : undefined
    return (await apiClient.post(`/encuestas/${id}/aportes`, datos, config)).data
  },
  configurar(id, opciones_abiertas) {
    return comoCreador(() => apiClient.put(`/encuestas/${id}/aportes/configuracion`, { opciones_abiertas }))
  },
  /** Sin texto se aprueba tal cual; con texto, editada */
  aprobar(id, idPropuesta, texto_opcion) {
    return comoCreador(() => apiClient.put(`/encuestas/${id}/aportes/${idPropuesta}/aprobar`, { texto_opcion }))
  },
  rechazar(id, idPropuesta) {
    return comoCreador(() => apiClient.put(`/encuestas/${id}/aportes/${idPropuesta}/rechazar`))
  }
}
