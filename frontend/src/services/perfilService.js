import apiClient from '@/config/axios'

export default {
  async obtener() {
    return (await apiClient.get('/usuarios/perfil')).data.data
  },
  async definirApodo(apodo) {
    return (await apiClient.put('/usuarios/apodo', { apodo })).data.data.apodo
  }
}
