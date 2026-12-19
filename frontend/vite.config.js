import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
    // El paquete de reportes trae sus dependencias; sin dedupe habría dos copias de
    // @greenborn/vue-greenborn-modal-manager y el ModalContainer no mostraría los modales del reporte.
    dedupe: ['vue', '@greenborn/vue-greenborn-modal-manager']
  },
  server: {
    port: 5177,
    host: true
  }
})
