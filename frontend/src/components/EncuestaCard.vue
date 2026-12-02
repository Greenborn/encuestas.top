<script setup>
import { computed } from 'vue'
import { CalendarClock, Vote } from 'lucide-vue-next'
import { isExpired, textoCierre, formatVotos, formatPercent, parseResultados } from '@/utils/helpers'
import { isAuthenticated } from '@/session/sso'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import ResultBar from '@/components/ui/ResultBar.vue'

const MAX_OPCIONES = 3

const props = defineProps({
  encuesta: { type: Object, required: true }
})

const emit = defineEmits(['ver-detalle', 'votar'])

const resultados = computed(() => parseResultados(props.encuesta.resultado_preliminar))

const opcionesConVotos = computed(() => {
  const ops = Array.isArray(props.encuesta.opciones) ? props.encuesta.opciones : []
  return ops
    .map(o => {
      const r = resultados.value[String(o.id_opcion)] || {}
      return { ...o, votos: Number(r.votos) || 0, porcentaje: Number(r.porcentaje) || 0 }
    })
    .sort((a, b) => b.votos - a.votos)
})

const opcionesVisibles = computed(() => opcionesConVotos.value.slice(0, MAX_OPCIONES))
const opcionesOcultas = computed(() => Math.max(0, opcionesConVotos.value.length - MAX_OPCIONES))

const totalVotos = computed(() =>
  Object.values(resultados.value).reduce((sum, o) => sum + (Number(o?.votos) || 0), 0)
)

const encuestaExpirada = computed(() => isExpired(props.encuesta.fecha_finalizacion))

const puedeVotar = computed(() => {
  // Sin sesión se ofrece votar si no venció
  if (!isAuthenticated()) return !encuestaExpirada.value
  return !!props.encuesta.puede_votar && !encuestaExpirada.value
})
</script>

<template>
  <article class="encuesta-card card">
    <div class="encuesta-card-top">
      <StatusBadge :expired="encuestaExpirada" />
      <span class="encuesta-card-meta"><CalendarClock :size="16" aria-hidden="true" />{{ textoCierre(encuesta.fecha_finalizacion) }}</span>
    </div>

    <h3 class="encuesta-card-title">{{ encuesta.titulo }}</h3>
    <p v-if="encuesta.descripcion" class="encuesta-card-desc">{{ encuesta.descripcion }}</p>

    <div class="encuesta-card-results">
      <template v-if="opcionesVisibles.length">
        <ResultBar
          v-for="o in opcionesVisibles"
          :key="o.id_opcion"
          :label="o.texto_opcion"
          :color="o.color"
          :votes="o.votos"
          :percent="o.porcentaje"
        />
        <p v-if="opcionesOcultas" class="encuesta-card-more">+{{ opcionesOcultas }} más</p>
      </template>
    </div>

    <p class="encuesta-card-total"><Vote :size="16" aria-hidden="true" />{{ formatVotos(totalVotos) }}</p>

    <div class="encuesta-card-actions">
      <button type="button" class="btn btn-outline-primary" @click="emit('ver-detalle', encuesta)">
        Ver detalle
      </button>
      <button v-if="puedeVotar" type="button" class="btn btn-primary" @click="emit('votar', encuesta)">
        Votar
      </button>
      <span v-else-if="!encuestaExpirada" class="encuesta-card-voted">Ya votaste</span>
    </div>
  </article>
</template>

<style scoped>
.encuesta-card { display: flex; flex-direction: column; width: 100%; padding: 1.25rem; }
.encuesta-card-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.75rem; }
.encuesta-card-meta, .encuesta-card-total { display: inline-flex; align-items: center; gap: 0.375rem; font-size: 0.875rem; color: var(--c-ink-2); }
.encuesta-card-title { font-size: 1.125rem; margin: 0 0 0.375rem; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.encuesta-card-desc { color: var(--c-ink-2); margin: 0; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.encuesta-card-results { flex: 1; margin: 0.75rem 0 0.5rem; }
.encuesta-card-more { margin: 0; font-size: 0.875rem; color: var(--c-ink-2); }
.encuesta-card-total { margin: 0 0 1rem; }
.encuesta-card-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.encuesta-card-actions .btn { flex: 1 1 8rem; min-height: 44px; }
.encuesta-card-voted { flex: 1 1 8rem; text-align: center; color: var(--c-ink-2); font-weight: 600; }
.encuesta-card :deep(.result-bar-head) { flex-wrap: nowrap; }
.encuesta-card :deep(.result-bar-text) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.encuesta-card :deep(.result-bar-value) { flex: none; }
</style>
