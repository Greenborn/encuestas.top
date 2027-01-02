import apiClient from '@/config/axios'
import { escribirComoAnonimo } from '@/services/anonimoService'
import { codigoError } from '@/utils/errores'

const base = (id) => `/encuestas/${id}/comentarios`
const conInvitacion = (invitacion) => (invitacion ? { 'X-Invitacion': invitacion } : {})

export const CATEGORIAS_DENUNCIA = {
  menores: 'Afecta a niñas, niños o adolescentes',
  violencia_amenazas: 'Violencia o amenazas',
  discriminacion: 'Discriminación o incitación al odio',
  genero: 'Violencia de género o contenido íntimo sin consentimiento',
  injurias: 'Calumnias, injurias o daño a la reputación',
  datos_personales: 'Datos personales o imagen sin permiso',
  derechos_autor: 'Derechos de autor o marcas',
  electoral: 'Infringe la veda electoral',
  engano_spam: 'Engaño, estafa, suplantación o spam',
  otro: 'Otro motivo'
}

export default {
  // Sin padre: comentarios raíz. cursor es el id del último recibido.
  async listar(id, { padre, cursor, invitacion } = {}) {
    return (await apiClient.get(base(id), { params: { padre, cursor }, headers: conInvitacion(invitacion) })).data.data
  },
  async publicar(id, texto, acepta_reglamento, id_padre, invitacion) {
    return (await apiClient.post(base(id), { texto, acepta_reglamento, id_padre }, { headers: conInvitacion(invitacion) })).data.data.comentario
  },
  async eliminar(id, idComentario) {
    return (await apiClient.delete(`${base(id)}/${idComentario}`)).data
  },
  async configurar(id, comentarios) {
    const enviar = () => apiClient.put(`${base(id)}/configuracion`, { comentarios })
    try {
      return (await enviar()).data
    } catch (err) {
      // Creador sin cuenta: hace falta la identidad anónima
      if (codigoError(err) !== 'ANON_REQUIRED') throw err
      return (await escribirComoAnonimo(enviar)).data
    }
  },
  async denunciar(id, datos) {
    return (await apiClient.post(`/encuestas/${id}/denuncias`, datos)).data.data
  }
}
