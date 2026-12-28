<script setup>
// Progreso de subida (0 a 100). Al llegar a 100 el servidor todavía procesa la imagen.
defineProps({ valor: { type: Number, required: true } })
</script>

<template>
  <div>
    <div class="progress" role="progressbar" aria-label="Subida de la portada" :aria-valuenow="valor" aria-valuemin="0" aria-valuemax="100">
      <div class="progress-bar" :class="{ 'progress-bar-striped progress-bar-animated': valor >= 100 }" :style="{ width: `${valor}%` }"></div>
    </div>
    <p class="form-text mb-0" role="status">{{ valor >= 100 ? 'Procesando la imagen…' : `Subiendo la imagen: ${valor}%` }}</p>
  </div>
</template>
