<template>
  <div class="loading-state" role="status" aria-live="polite">
    <span class="spinner-border text-primary" aria-hidden="true"></span>
    <p class="loading-state-text">{{ text }}</p>
  </div>
</template>

<script setup>
defineProps({ text: { type: String, default: 'Cargando…' } })
</script>
