<template>
  <div v-if="autoUpdate.updateAvailable.value" class="update-banner">
    <span>Hay una nueva versión disponible.</span>
    <button
      type="button"
      class="btn btn-success btn-sm"
      :disabled="autoUpdate.actualizando.value"
      @click="autoUpdate.aplicarActualizacion()"
    >
      {{ autoUpdate.actualizando.value ? 'Actualizando…' : 'Actualizar ahora' }}
    </button>
  </div>
</template>

<script setup>
import { autoUpdate } from '../composables/useVersion'
</script>

<style scoped>
.update-banner {
  position: fixed;
  bottom: 1rem;
  left: 1rem;
  right: 1rem;
  margin-inline: auto;
  width: fit-content;
  z-index: 2000;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  background: #212529;
  color: #fff;
  padding: 0.75rem 1.25rem;
  border-radius: 0.5rem;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
}

@media (max-width: 575.98px) {
  .update-banner {
    flex-wrap: wrap;
    justify-content: center;
    text-align: center;
  }
}
</style>
