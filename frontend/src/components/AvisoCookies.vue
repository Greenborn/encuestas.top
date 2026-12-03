<script setup>
import { ref, nextTick } from 'vue'

// Aviso informativo, no pide consentimiento: hoy solo se usa almacenamiento técnico.
// Si se agrega algo no esencial (analítica, publicidad, etc.), este aviso no alcanza:
// hay que bloquearlo hasta que se acepte y permitir rechazarlo.
const CLAVE = 'encuestas_top_aviso_cookies'

const yaVisto = () => {
  try {
    return localStorage.getItem(CLAVE) === '1'
  } catch {
    return false // almacenamiento bloqueado: se muestra el aviso
  }
}

const visible = ref(!yaVisto())

const cerrar = async () => {
  try {
    localStorage.setItem(CLAVE, '1')
  } catch { /* bloqueado: queda cerrado hasta recargar la página */ }
  visible.value = false
  // El botón desaparece: el foco pasa al contenido para no perderse
  await nextTick()
  document.getElementById('contenido')?.focus({ preventScroll: true })
}
</script>

<template>
  <section v-if="visible" class="aviso-cookies" aria-labelledby="aviso-cookies-titulo">
    <div class="container aviso-cookies-inner">
      <div class="aviso-cookies-texto">
        <h2 id="aviso-cookies-titulo">Cookies y datos en tu navegador</h2>
        <p>
          Usamos cookies y almacenamiento local solo para que el sitio funcione, como ingresar con tu cuenta o
          votar sin cuenta. No usamos publicidad ni analítica.
          <router-link to="/cookies">Ver el detalle</router-link>
        </p>
      </div>
      <button type="button" class="btn btn-primary" @click="cerrar">Entendido</button>
    </div>
  </section>
</template>

<style scoped>
/* Va en el flujo de la página (no es fijo): así nunca tapa contenido ni controles */
.aviso-cookies {
  background: var(--c-accent-soft);
  border-bottom: 1px solid var(--c-accent);
  padding: 0.875rem 0;
}
.aviso-cookies-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 2rem;
}
.aviso-cookies-texto { flex: 1 1 18rem; }
.aviso-cookies h2 { font-size: 1rem; margin-bottom: 0.25rem; }
.aviso-cookies p { margin: 0; font-size: 0.9375rem; }
.aviso-cookies a { text-decoration: underline; text-underline-offset: 3px; color: var(--c-primary-hover); }
@media (max-width: 575.98px) {
  .aviso-cookies .btn { width: 100%; }
}
@media print {
  .aviso-cookies { display: none; }
}
</style>
