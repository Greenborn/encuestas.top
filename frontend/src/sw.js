import { iniciarSw } from '@greenborn/vue-greenborn-pwa/sw'

// Precache y SKIP_WAITING (para "Actualizar ahora") vienen del paquete.
iniciarSw(self, {
  manifest: self.__WB_MANIFEST,
})
