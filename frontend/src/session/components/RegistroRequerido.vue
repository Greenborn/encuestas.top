<template>
  <div class="registro">
    <div class="container registro-wrap">
      <section class="registro-card card">
        <h1>Ingresá para participar</h1>
        <p v-if="$route.query.error" class="alert alert-danger" role="alert">
          No pudimos completar el ingreso. Probá de nuevo.
        </p>
        <p class="registro-texto">
          Para esta función necesitás una cuenta. Ingresá con tu cuenta de Google y volvés a lo que estabas haciendo.
          Las encuestas sin cuenta se pueden crear y votar sin ingresar.
        </p>
        <ul class="registro-lista">
          <li><Check :size="18" aria-hidden="true" /> Crear encuestas que piden cuenta para votar</li>
          <li><Check :size="18" aria-hidden="true" /> Votar en las encuestas con Google</li>
        </ul>
        <button type="button" class="btn btn-primary btn-lg registro-btn" @click="irARegistro">
          Ingresar con Google
        </button>
        <p class="registro-legal">
          Al ingresar aceptás la
          <a href="https://greenborn.com.ar/politica-privacidad.html" target="_blank" rel="noopener">Política de privacidad</a>
          y las
          <a href="https://greenborn.com.ar/condiciones-servicio.html" target="_blank" rel="noopener">Condiciones de servicio</a>.
        </p>
      </section>
    </div>
  </div>
</template>

<script setup>
import { Check } from 'lucide-vue-next'
import { getSSOLoginUrl } from '../../session/sso'

function irARegistro() {
  window.location.href = getSSOLoginUrl()
}
</script>

<style scoped>
.registro { padding: 3rem 0 4rem; }
.registro-wrap { max-width: 520px; }
.registro-card { padding: 2rem; }
.registro-card h1 { font-size: 1.75rem; }
.registro-texto { color: var(--c-ink-2); }
.registro-lista { list-style: none; padding: 0; margin: 0 0 1.5rem; display: grid; gap: 0.5rem; }
.registro-lista li { display: flex; align-items: center; gap: 0.5rem; }
.registro-lista svg { color: var(--c-success); flex: none; }
.registro-btn { width: 100%; }
.registro-legal { font-size: 0.875rem; color: var(--c-ink-2); margin: 1.25rem 0 0; }
@media (max-width: 575.98px) { .registro-card { padding: 1.25rem; } }
</style>
