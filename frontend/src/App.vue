<script setup>
import { RouterView } from 'vue-router'
import NavBar from '@/components/layout/NavBar.vue'
import AvisoCookies from '@/components/AvisoCookies.vue'
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager'
import '@greenborn/vue-greenborn-modal-manager/style.css'
import { ReporteContextual } from '@greenborn/vue-greenborn-reporte-contextual'
import '@greenborn/vue-greenborn-reporte-contextual/style.css'
import UpdateBanner from '@/components/UpdateBanner.vue'
import { version as appVersion } from '../package.json'

const year = new Date().getFullYear()
// El reporte contextual pasa por nuestra API, que limita los envíos y reenvía al SGI.
// El paquete agrega /api a la base que recibe.
const apiReportes = import.meta.env.VITE_API_BASE_URL?.replace(/\/api\/?$/, '')

// El href #contenido chocaría con el router por hash: se mueve el foco a mano
const irAlContenido = () => {
  const main = document.getElementById('contenido')
  if (!main) return
  main.focus()
  main.scrollIntoView()
}
</script>

<template>
  <div class="app-shell">
    <a class="skip-link" href="#contenido" @click.prevent="irAlContenido">Saltar al contenido</a>
    <NavBar />
    <AvisoCookies />
    <main id="contenido" class="main-content" tabindex="-1">
      <RouterView />
    </main>
    <footer class="site-footer">
      <div class="container site-footer-inner">
        <p class="site-footer-brand">
          <span class="site-footer-name">Encuesta<span class="site-footer-dot">.top</span></span>
          <span class="site-footer-year">© {{ year }}</span>
          <span class="site-footer-version">v{{ appVersion }}</span>
        </p>
        <nav class="site-footer-links" aria-label="Información legal">
          <router-link to="/privacidad-encuestas">Privacidad e imágenes</router-link>
          <router-link to="/cookies">Cookies</router-link>
          <a href="/politica-privacidad.html" target="_blank" rel="noopener">Política de privacidad</a>
          <a href="/condiciones-uso.html" target="_blank" rel="noopener">Condiciones de uso</a>
          <a href="/reglamento.html" target="_blank" rel="noopener">Reglamento</a>
          <a href="/eliminacion-datos.html" target="_blank" rel="noopener">Eliminación de datos</a>
        </nav>
        <p class="site-footer-credit">
          Un desarrollo de <a href="https://greenborn.com.ar" target="_blank" rel="noopener">Greenborn Software</a>
        </p>
      </div>
    </footer>
    <UpdateBanner />
    <ModalContainer />
    <ReporteContextual
      v-if="apiReportes"
      :api-base-url="apiReportes"
      :version="appVersion"
      slug-proyecto="aplicacion_de_encuesta_encuestatop"
    />
  </div>
</template>

<style>
.app-shell { flex: 1 0 auto; display: flex; flex-direction: column; min-height: 100vh; }
.main-content { flex: 1 0 auto; outline: none; }

.skip-link {
  position: absolute;
  left: 0.75rem;
  top: -4rem;
  z-index: 2000;
  background: var(--c-primary);
  color: #fff;
  padding: 0.65rem 1rem;
  border-radius: var(--radius-sm);
}
.skip-link:focus { top: 0.75rem; color: #fff; }

.site-footer {
  margin-top: 4rem;
  padding: 2rem 0;
  background: var(--c-surface);
  border-top: 1px solid var(--c-border);
  color: var(--c-ink-2);
  font-size: 0.9375rem;
}
.site-footer-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 2rem;
}
.site-footer p { margin: 0; }
.site-footer-brand { display: flex; align-items: baseline; gap: 0.75rem; }
.site-footer-name { font-weight: 700; color: var(--c-ink); }
.site-footer-dot { color: var(--c-primary); }
.site-footer-version { color: var(--c-muted, inherit); font-size: 0.85em; }
.site-footer-links { display: flex; flex-wrap: wrap; gap: 0 1.25rem; }
.site-footer a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.site-footer-credit a { min-height: 0; }
@media (max-width: 575.98px) {
  .site-footer-inner { flex-direction: column; align-items: flex-start; }
}
</style>
