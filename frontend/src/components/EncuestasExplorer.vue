<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { Search, ChevronLeft, ChevronRight, Plus, Inbox, SearchX } from 'lucide-vue-next'
import EncuestaCard from '@/components/EncuestaCard.vue'
import VotarModal from '@/components/VotarModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingState from '@/components/ui/LoadingState.vue'
import { useEncuestas } from '@/composables/useEncuestas'

const props = defineProps({
  compact: { type: Boolean, default: false },
  mias: { type: Boolean, default: false }
})

const router = useRouter()
const {
  encuestas, loading, error, searchInput, page, totalPages,
  hayBusqueda, cargar
} = useEncuestas({
  limit: props.compact ? 6 : 12,
  mias: props.mias,
  recordar: props.compact ? null : (props.mias ? 'mias' : 'todas')
})

const visibles = computed(() => props.compact ? encuestas.value.slice(0, 6) : encuestas.value)
const seleccionada = ref(null)

const verDetalle = (e) => router.push(`/encuestas/${e.id_encuesta}`)
const gracias = ref(false)
const votar = (e) => { gracias.value = false; seleccionada.value = e }
const votoExitoso = () => { seleccionada.value = null; gracias.value = true; cargar() }

// Al cerrar sesión se recarga para no mostrar el estado de la cuenta anterior
const alSalir = () => { gracias.value = false; cargar() }
onMounted(() => window.addEventListener('app_encuestas_logout', alSalir))
onBeforeUnmount(() => window.removeEventListener('app_encuestas_logout', alSalir))
</script>

<template>
  <section class="explorer" aria-labelledby="explorer-titulo">
    <header class="explorer-header">
      <div>
        <h2 v-if="compact" id="explorer-titulo" class="explorer-title">Encuestas para explorar</h2>
        <h1 v-else id="explorer-titulo" class="explorer-title">{{ mias ? 'Mis encuestas' : 'Encuestas' }}</h1>
        <p class="explorer-sub">{{ mias ? 'Las que creaste con tu cuenta o desde este navegador.' : 'Mirá las encuestas públicas y sumá tu voto.' }}</p>
      </div>
      <router-link v-if="!compact" to="/encuestas/nueva" class="btn btn-primary">
        <Plus :size="18" aria-hidden="true" /> Crear encuesta
      </router-link>
    </header>

    <div v-if="gracias" class="alert alert-success" role="status">
      <strong>¡Gracias por votar!</strong> Tu voto quedó registrado.
    </div>

    <div class="explorer-search">
      <label for="buscar-encuestas" class="visually-hidden">Buscar encuestas</label>
      <Search :size="18" class="explorer-search-icon" aria-hidden="true" />
      <input
        id="buscar-encuestas"
        v-model="searchInput"
        type="search"
        class="form-control"
        placeholder="Buscar por título o descripción"
        autocomplete="off"
      >
    </div>

    <LoadingState v-if="loading && !encuestas.length" text="Cargando encuestas…" />

    <div v-else-if="error" class="alert alert-danger explorer-error" role="alert">
      <span>{{ error }}</span>
      <button type="button" class="btn btn-outline-primary btn-sm" @click="cargar">Reintentar</button>
    </div>

    <EmptyState
      v-else-if="!visibles.length && hayBusqueda"
      title="No encontramos encuestas"
      text="Probá con otras palabras o revisá la ortografía."
    >
      <template #icon><SearchX :size="40" /></template>
      <button type="button" class="btn btn-outline-primary" @click="searchInput = ''">Borrar búsqueda</button>
    </EmptyState>

    <EmptyState
      v-else-if="!visibles.length"
      :title="mias ? 'Todavía no creaste encuestas' : 'Todavía no hay encuestas'"
      text="Creá la primera y compartila para empezar a recibir votos."
    >
      <template #icon><Inbox :size="40" /></template>
      <router-link to="/encuestas/nueva" class="btn btn-primary">Crear encuesta</router-link>
    </EmptyState>

    <div v-else class="explorer-body" :class="{ 'is-loading': loading }" :aria-busy="loading">
      <ul class="explorer-grid">
        <li v-for="e in visibles" :key="e.id_encuesta">
          <EncuestaCard :encuesta="e" @ver-detalle="verDetalle" @votar="votar" />
        </li>
      </ul>

      <nav v-if="!compact && totalPages > 1" class="explorer-pager" aria-label="Paginación">
        <button type="button" class="btn btn-outline-primary" :disabled="page <= 1 || loading" @click="page--">
          <ChevronLeft :size="18" aria-hidden="true" /> Anterior
        </button>
        <span class="explorer-page">Página {{ page }} de {{ totalPages }}</span>
        <button type="button" class="btn btn-outline-primary" :disabled="page >= totalPages || loading" @click="page++">
          Siguiente <ChevronRight :size="18" aria-hidden="true" />
        </button>
      </nav>

      <p v-if="compact" class="explorer-more">
        <router-link to="/encuestas" class="btn btn-outline-primary">Ver todas</router-link>
      </p>
    </div>

    <VotarModal
      v-if="seleccionada"
      :encuesta="seleccionada"
      @close="seleccionada = null"
      @voto-exitoso="votoExitoso"
      @refrescar="cargar"
    />
  </section>
</template>

<style scoped>
.explorer-header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 1rem; margin-bottom: 1.25rem; }
.explorer-title { margin: 0; }
.explorer-sub { margin: 0.25rem 0 0; color: var(--c-ink-2); }
.explorer-search { position: relative; max-width: 32rem; margin-bottom: 1.5rem; }
.explorer-search-icon { position: absolute; left: 0.875rem; top: 50%; transform: translateY(-50%); color: var(--c-ink-2); pointer-events: none; }
.explorer-search .form-control { padding-left: 2.5rem; min-height: 44px; }
.explorer-error { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
.explorer-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr)); gap: 1.25rem; }
.explorer-grid > li { display: flex; min-width: 0; }
.explorer-body.is-loading { opacity: 0.6; }
.explorer-pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.75rem; margin-top: 1.75rem; }
.explorer-page { color: var(--c-ink-2); }
.explorer-more { text-align: center; margin: 1.5rem 0 0; }
@media (max-width: 575.98px) {
  /* Anterior y Siguiente comparten fila; el número de página va debajo */
  .explorer-pager .btn { flex: 1 1 0; }
  .explorer-page { order: 1; flex-basis: 100%; text-align: center; }
}
</style>
