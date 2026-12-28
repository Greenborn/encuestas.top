<script setup>
import { ref, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import FeedEncuesta from '@/components/FeedEncuesta.vue'
import VotarModal from '@/components/VotarModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import encuestasService from '@/services/encuestasService'

// Scroll infinito de las encuestas públicas (inicio en celular)
const TANDA = 10
const router = useRouter()
const { mostrar_modal } = useModal()

const encuestas = ref([])
const hayMas = ref(true)
const cargando = ref(false)
const error = ref(false)
const gracias = ref(false)
const centinela = ref(null)
let pagina = 0
let vigente = 0
let observador = null

// Sin "mias": el servidor no devuelve privadas ni retiradas
const pedir = async (page) => (await encuestasService.getEncuestas({ page, limit: TANDA })).data

// El observador avisa solo cuando cambia la intersección: al volver a observar, si el centinela
// sigue a la vista, pide la tanda que sigue
const observar = async () => {
  await nextTick()
  observador?.disconnect()
  if (centinela.value) observador?.observe(centinela.value)
}

const cargarMas = async () => {
  if (cargando.value || !hayMas.value) return
  const actual = vigente
  cargando.value = true
  error.value = false
  // Con un pedido en curso o con error no se observa: así no hay duplicados ni bucles
  observador?.disconnect()
  try {
    const res = await pedir(pagina + 1)
    if (actual !== vigente) return
    pagina++
    // Si se publicaron encuestas entretanto, las páginas se corren: se descartan las repetidas
    const vistas = new Set(encuestas.value.map((e) => e.id_encuesta))
    encuestas.value.push(...res.encuestas.filter((e) => !vistas.has(e.id_encuesta)))
    hayMas.value = pagina < res.pagination.pages
  } catch {
    if (actual === vigente) error.value = true
  }
  if (actual !== vigente) return
  cargando.value = false
  if (!error.value) observar()
}

const reiniciar = () => {
  vigente++
  pagina = 0
  encuestas.value = []
  hayMas.value = true
  cargando.value = error.value = gracias.value = false
  cargarMas()
}

// Después de votar se actualiza solo la tanda de esa encuesta, sin perder la posición
const refrescar = async (encuesta) => {
  const actual = vigente
  const indice = encuestas.value.findIndex((e) => e.id_encuesta === encuesta.id_encuesta)
  try {
    const res = await pedir(Math.floor(indice / TANDA) + 1)
    if (actual !== vigente) return
    const nuevas = new Map(res.encuestas.map((e) => [e.id_encuesta, e]))
    encuestas.value = encuestas.value.map((e) => nuevas.get(e.id_encuesta) || e)
  } catch {
    // La card queda como estaba; el voto ya está registrado
  }
}

const verDetalle = (e) => router.push(`/encuestas/${e.id_encuesta}`)
const votar = (e) => {
  gracias.value = false
  mostrar_modal(VotarModal, 'Votar', {
    encuesta: e,
    onVotoExitoso: () => { gracias.value = true; refrescar(e) },
    onRefrescar: () => refrescar(e)
  })
}

onMounted(() => {
  observador = new IntersectionObserver((entradas) => { if (entradas.some((x) => x.isIntersecting)) cargarMas() }, { rootMargin: '200px' })
  observar()
  window.addEventListener('app_encuestas_logout', reiniciar)
})
onBeforeUnmount(() => {
  vigente++
  observador?.disconnect()
  observador = null
  window.removeEventListener('app_encuestas_logout', reiniciar)
})
</script>

<template>
  <section class="feed" aria-labelledby="feed-titulo">
    <h2 id="feed-titulo">Encuestas para explorar</h2>
    <div v-if="gracias" class="alert alert-success" role="status">
      <strong>¡Gracias por votar!</strong> Tu voto quedó registrado.
    </div>

    <ul class="feed-grid">
      <li v-for="e in encuestas" :key="e.id_encuesta">
        <FeedEncuesta :encuesta="e" @ver-detalle="verDetalle" @votar="votar" />
      </li>
    </ul>

    <div v-if="error" class="alert alert-danger d-flex flex-wrap justify-content-between align-items-center gap-2" role="alert">
      <span>No pudimos cargar las encuestas.</span>
      <button type="button" class="btn btn-outline-primary" @click="cargarMas">Reintentar</button>
    </div>
    <div v-else-if="hayMas" ref="centinela" class="feed-estado" role="status">
      {{ cargando ? 'Cargando encuestas…' : '' }}
    </div>
    <EmptyState v-else-if="!encuestas.length" title="Todavía no hay encuestas" text="Creá la primera y compartila para empezar a recibir votos.">
      <router-link to="/encuestas/nueva" class="btn btn-primary">Crear encuesta</router-link>
    </EmptyState>
    <p v-else class="feed-estado">No hay más encuestas.</p>
  </section>
</template>

<style scoped>
.feed-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 2rem; }
.feed-grid:not(:empty) { margin-bottom: 1.5rem; }
.feed-estado { min-height: 1.5rem; text-align: center; color: var(--c-ink-2); }
</style>
