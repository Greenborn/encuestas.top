import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { greenbornPwa } from '@greenborn/vue-greenborn-pwa/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [
    vue(),
    // PWA (manifest, íconos, injectManifest): ver @greenborn/vue-greenborn-pwa. El SW propio es src/sw.js.
    greenbornPwa({
      name: 'Encuesta.top',
      shortName: 'Encuesta',
      description: 'Creá tu encuesta en minutos, compartila y mirá los resultados.',
      themeColor: '#1F4FA3',
    }),
  ],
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
