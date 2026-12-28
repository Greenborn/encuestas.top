<script setup>
import { computed, ref, watch } from 'vue'
import { urlPortada, estiloRecorte } from '@/utils/portadas'

// Portada a todo el ancho en 3:1. El encuadre elegido se aplica por CSS; sin él, se centra.
const props = defineProps({
  nombre: { type: String, default: null },
  recorte: { type: [String, Object], default: null },
  src: { type: String, default: '' }, // vista previa local, antes de subir
  variante: { type: String, default: 'og' }
})
const fallo = ref(false)
watch(() => [props.nombre, props.src], () => { fallo.value = false })
const origen = computed(() => props.src || (props.nombre ? urlPortada(props.nombre, props.variante) : ''))
</script>

<template>
  <div v-if="origen && !fallo" class="portada">
    <img :src="origen" :style="estiloRecorte(recorte)" alt="" loading="lazy" decoding="async" @error="fallo = true">
  </div>
</template>

<style scoped>
.portada { position: relative; flex: none; width: 100%; aspect-ratio: 3 / 1; background: var(--c-bg); border-radius: var(--radius-sm); overflow: hidden; }
.portada img { display: block; width: 100%; height: 100%; object-fit: cover; }
</style>
