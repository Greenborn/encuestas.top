import apiClient from '@/config/axios'
import { crearGestorIdentidad, conIdentidad } from '@/session/anonimo'

const gestor = crearGestorIdentidad(async ({ sinCabecera }) => {
  const res = await apiClient.get('/anonimo/sesion', { skipAnonHeader: !!sinCabecera })
  return res.data?.data
})

export const asegurarIdentidad = () => gestor.asegurar()

// Ejecuta una escritura anónima: identidad fresca antes y un reintento ante ANON_REQUIRED
export const escribirComoAnonimo = (fn) => conIdentidad(asegurarIdentidad, fn)
