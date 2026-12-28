<script setup>
import { ref, watch } from 'vue'
import { urlPortada } from '@/utils/portadas'

// Portada completa (sin recortar) sobre fondo neutro, en proporción 16:9
const props = defineProps({ nombre: { type: String, default: null } })
const fallo = ref(false)
watch(() => props.nombre, () => { fallo.value = false })
</script>

<template>
  <div v-if="nombre && !fallo" class="portada">
    <img
      :src="urlPortada(nombre, 'card')"
      :srcset="`${urlPortada(nombre, 'mini')} 320w, ${urlPortada(nombre, 'card')} 640w, ${urlPortada(nombre, 'full')} 1920w`"
      sizes="(max-width: 575px) 100vw, 640px"
      alt="" loading="lazy" decoding="async" @error="fallo = true"
    >
  </div>
</template>

<style scoped>
.portada { aspect-ratio: 16 / 9; background: var(--c-bg); border-radius: var(--radius-sm); overflow: hidden; }
.portada img { display: block; width: 100%; height: 100%; object-fit: contain; }
</style>
