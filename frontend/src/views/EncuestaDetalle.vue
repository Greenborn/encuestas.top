<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ArrowLeft, Share2, CalendarClock, CircleCheck, TriangleAlert } from 'lucide-vue-next'
import encuestasService from '@/services/encuestasService'
import { isAuthenticated } from '../session/sso'
import { isExpired, formatDateShort, textoCierre } from '@/utils/helpers'
import GraficoResultados from '@/components/GraficoResultados.vue'
import CompartirModal from '@/components/CompartirModal.vue'
import VotarModal from '@/components/VotarModal.vue'
import ConfirmarVotoModal from '@/components/ConfirmarVotoModal.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import LoadingState from '@/components/ui/LoadingState.vue'
import EmptyState from '@/components/ui/EmptyState.vue'

const KEY_PENDIENTE = 'encuestas_top_voto_pendiente'
const KEY_RETURN = 'encuestas_top_return_id'

// Rechazos definitivos del backend: reintentar no sirve
const ERRORES_DEFINITIVOS = {
  ALREADY_VOTED: 'Ya habías votado en esta encuesta, así que no hace falta que lo hagas de nuevo.',
  POLL_FINISHED: 'La encuesta ya cerró y no se puede votar.',
  OPTION_NOT_FOUND: 'La opción que habías elegido ya no existe en esta encuesta.',
  POLL_NOT_FOUND: 'No encontramos la encuesta en la que querías votar.'
}

const router = useRouter()
const route = useRoute()

const encuesta = ref(null)
const loading = ref(true)
const error = ref(null)
const showCompartirModal = ref(false)
const showVotarModal = ref(false)
const showConfirmarVotoModal = ref(false)
const opcionPendiente = ref(null)
const votoPendienteProcesado = ref(false)
const gracias = ref(false)
const errorVotoPendiente = ref(null) // { mensaje, reintentable }
const enviandoPendiente = ref(false)
let cargaSeq = 0

const cerrada = computed(() => !!encuesta.value && isExpired(encuesta.value.fecha_finalizacion))
const logueado = computed(() => isAuthenticated())
const puedeVotar = computed(() => !!encuesta.value && !cerrada.value && (!logueado.value || !encuesta.value.ya_voto))
const yaVoto = computed(() => !!encuesta.value && logueado.value && !!encuesta.value.ya_voto)
const hayOpciones = computed(() => !!encuesta.value && Array.isArray(encuesta.value.opciones) && encuesta.value.opciones.length > 0)

const cargarDatos = async ({ silencioso = false } = {}) => {
  const seq = ++cargaSeq
  const id = route.params.id
  if (!silencioso) loading.value = true
  error.value = null
  try {
    const res = await encuestasService.getEncuesta(id)
    if (seq !== cargaSeq) return
    encuesta.value = res.data
  } catch (err) {
    if (seq !== cargaSeq) return
    console.error('Error cargando encuesta:', err)
    if (!silencioso) encuesta.value = null
    error.value = err?.response?.status === 404
      ? 'No encontramos esta encuesta. Puede que se haya eliminado o que el enlace esté incompleto.'
      : 'No pudimos cargar la encuesta. Revisá tu conexión e intentá de nuevo.'
  } finally {
    if (seq === cargaSeq) loading.value = false
  }
}

const limpiarPendiente = () => {
  localStorage.removeItem(KEY_PENDIENTE)
  localStorage.removeItem(KEY_RETURN)
}

const resetEstado = () => {
  encuesta.value = null
  opcionPendiente.value = null
  votoPendienteProcesado.value = false
  showConfirmarVotoModal.value = false
  showVotarModal.value = false
  showCompartirModal.value = false
  gracias.value = false
  errorVotoPendiente.value = null
}

const handleVotar = () => { showVotarModal.value = true }

const handleVotoExitoso = () => {
  showVotarModal.value = false
  gracias.value = true
  cargarDatos({ silencioso: true })
}

const handleCompartir = () => { showCompartirModal.value = true }

onMounted(cargarDatos)

onBeforeUnmount(() => { cargaSeq++ })

// Al cambiar de /encuestas/1 a /encuestas/2 el componente se reutiliza
watch(() => route.params.id, (nuevo, viejo) => {
  if (nuevo === viejo || nuevo === undefined) return
  resetEstado()
  cargarDatos()
})

// Mostrar la confirmación del voto pendiente tras iniciar sesión
const evaluarVotoPendiente = (enc) => {
  const votoPendiente = localStorage.getItem(KEY_PENDIENTE)
  const returnId = localStorage.getItem(KEY_RETURN)
  if (
    !isAuthenticated() || !votoPendiente || !returnId ||
    votoPendienteProcesado.value ||
    String(returnId) !== String(route.params.id) ||
    !enc || !enc.opciones || enc.opciones.length === 0
  ) return
  try {
    const { id_encuesta, id_opcion } = JSON.parse(votoPendiente)
    if (String(id_encuesta) !== String(route.params.id) || !id_opcion) return
    votoPendienteProcesado.value = true
    if (isExpired(enc.fecha_finalizacion)) {
      limpiarPendiente()
      errorVotoPendiente.value = { mensaje: ERRORES_DEFINITIVOS.POLL_FINISHED, reintentable: false }
      return
    }
    if (enc.ya_voto) {
      limpiarPendiente()
      errorVotoPendiente.value = { mensaje: ERRORES_DEFINITIVOS.ALREADY_VOTED, reintentable: false }
      return
    }
    const opcion = enc.opciones.find(o => o.id_opcion == id_opcion)
    if (!opcion) {
      limpiarPendiente()
      errorVotoPendiente.value = { mensaje: ERRORES_DEFINITIVOS.OPTION_NOT_FOUND, reintentable: false }
      return
    }
    opcionPendiente.value = opcion
    showConfirmarVotoModal.value = true
  } catch {
    limpiarPendiente()
  }
}

watch(() => encuesta.value, evaluarVotoPendiente, { immediate: true })

const confirmarVotoPendiente = async () => {
  if (enviandoPendiente.value) return
  const votoPendiente = localStorage.getItem(KEY_PENDIENTE)
  if (!votoPendiente) { showConfirmarVotoModal.value = false; return }
  enviandoPendiente.value = true
  errorVotoPendiente.value = null
  try {
    const { id_encuesta, id_opcion } = JSON.parse(votoPendiente)
    await encuestasService.votar(id_encuesta, { id_opcion })
    limpiarPendiente()
    showConfirmarVotoModal.value = false
    gracias.value = true
    cargarDatos({ silencioso: true })
  } catch (err) {
    showConfirmarVotoModal.value = false
    const codigo = err?.response?.data?.error
    if (codigo && ERRORES_DEFINITIVOS[codigo]) {
      limpiarPendiente()
      errorVotoPendiente.value = { mensaje: ERRORES_DEFINITIVOS[codigo], reintentable: false }
      if (codigo === 'ALREADY_VOTED' || codigo === 'POLL_FINISHED') cargarDatos({ silencioso: true })
    } else {
      // Error de red, sesión vencida o del servidor: se conserva el voto para reintentar
      errorVotoPendiente.value = {
        mensaje: 'No pudimos registrar tu voto. Tu elección sigue guardada: probá de nuevo en unos instantes.',
        reintentable: true
      }
    }
  } finally {
    enviandoPendiente.value = false
  }
}

const reintentarVotoPendiente = () => {
  errorVotoPendiente.value = null
  showConfirmarVotoModal.value = true
}

const descartarVotoPendiente = () => {
  limpiarPendiente()
  errorVotoPendiente.value = null
  showConfirmarVotoModal.value = false
}

const cancelarVotoPendiente = () => {
  descartarVotoPendiente()
  router.replace(`/encuestas/${route.params.id}`)
}
</script>

<template>
  <div class="detalle">
    <div class="container detalle-container">
      <LoadingState v-if="loading" text="Cargando la encuesta…" />

      <div v-else-if="error && !encuesta" class="alert alert-danger" role="alert">
        <p class="mb-2">{{ error }}</p>
        <button type="button" class="btn btn-outline-primary btn-sm me-2" @click="cargarDatos()">Reintentar</button>
        <router-link to="/encuestas" class="btn btn-outline-secondary btn-sm">Ver encuestas</router-link>
      </div>

      <template v-else-if="encuesta">
        <div class="detalle-acciones">
          <router-link to="/encuestas" class="btn btn-outline-secondary">
            <ArrowLeft :size="18" aria-hidden="true" /> Volver a encuestas
          </router-link>
          <button type="button" class="btn btn-outline-primary" @click="handleCompartir">
            <Share2 :size="18" aria-hidden="true" /> Compartir
          </button>
        </div>

        <article class="detalle-card">
          <header class="detalle-head">
            <StatusBadge :expired="cerrada" />
            <h1 class="detalle-titulo">{{ encuesta.titulo }}</h1>
            <p v-if="encuesta.descripcion" class="detalle-descripcion">{{ encuesta.descripcion }}</p>
            <p class="detalle-meta">
              <CalendarClock :size="18" aria-hidden="true" />
              <span>{{ textoCierre(encuesta.fecha_finalizacion) }}</span>
              <span v-if="encuesta.fecha_creacion" class="detalle-meta-sec">· Creada el {{ formatDateShort(encuesta.fecha_creacion) }}</span>
            </p>
          </header>

          <div class="detalle-body">
            <div v-if="gracias" class="alert alert-success d-flex align-items-start gap-2" role="status">
              <CircleCheck :size="20" class="flex-none mt-1" aria-hidden="true" />
              <span><strong>¡Gracias por votar!</strong> Tu voto quedó registrado y ya se suma a los resultados.</span>
            </div>

            <div v-if="errorVotoPendiente" class="alert alert-danger" role="alert">
              <div class="d-flex align-items-start gap-2">
                <TriangleAlert :size="20" class="flex-none mt-1" aria-hidden="true" />
                <span>{{ errorVotoPendiente.mensaje }}</span>
              </div>
              <div class="mt-2 d-flex flex-wrap gap-2">
                <button v-if="errorVotoPendiente.reintentable" type="button" class="btn btn-primary btn-sm"
                  :disabled="enviandoPendiente" @click="reintentarVotoPendiente">Reintentar</button>
                <button v-if="errorVotoPendiente.reintentable" type="button" class="btn btn-outline-secondary btn-sm"
                  @click="descartarVotoPendiente">Descartar mi elección</button>
                <button v-else type="button" class="btn btn-outline-secondary btn-sm"
                  @click="errorVotoPendiente = null">Entendido</button>
              </div>
            </div>

            <div v-if="error" class="alert alert-warning" role="alert">
              No pudimos actualizar los resultados. <button type="button" class="btn btn-link p-0 align-baseline" @click="cargarDatos({ silencioso: true })">Reintentar</button>
            </div>

            <div v-if="puedeVotar && !gracias" class="alert alert-info d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span>{{ logueado ? 'Elegí tu opción y dejá tu voto.' : 'Para votar necesitás ingresar. Te llevamos y volvés a esta encuesta.' }}</span>
              <button type="button" class="btn btn-primary" @click="handleVotar">Votar</button>
            </div>
            <p v-else-if="yaVoto && !gracias" class="alert alert-success mb-3" role="status">
              Ya votaste en esta encuesta. Gracias por participar.
            </p>
            <p v-else-if="cerrada" class="alert alert-warning mb-3" role="status">
              Esta encuesta ya cerró y no se puede votar. Podés ver los resultados finales.
            </p>

            <h2 class="detalle-resultados">Resultados</h2>

            <GraficoResultados v-if="hayOpciones" :resultados="encuesta.resultado_preliminar || {}"
              :opciones="encuesta.opciones" />
            <EmptyState v-else title="Esta encuesta todavía no tiene opciones"
              text="Cuando se carguen las opciones, vas a poder votar y ver los resultados acá." />
          </div>
        </article>
      </template>
    </div>

    <CompartirModal v-if="showCompartirModal && encuesta" :encuesta="encuesta" @close="showCompartirModal = false">
      <template #grafico>
        <GraficoResultados v-if="hayOpciones" :resultados="encuesta.resultado_preliminar || {}"
          :opciones="encuesta.opciones" :exportable="false" />
      </template>
    </CompartirModal>

    <VotarModal v-if="showVotarModal && encuesta" :encuesta="encuesta" @close="showVotarModal = false"
      @voto-exitoso="handleVotoExitoso" />

    <ConfirmarVotoModal v-if="showConfirmarVotoModal && opcionPendiente" :opcion="opcionPendiente"
      @confirm="confirmarVotoPendiente" @cancel="cancelarVotoPendiente" />
  </div>
</template>

<style scoped>
.detalle { padding: 1.5rem 0 4rem; }
.detalle-container { max-width: 820px; }
.detalle-acciones {
  display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; margin-bottom: 1rem;
}
.detalle-acciones .btn { display: inline-flex; align-items: center; gap: 0.4rem; }
.detalle-card {
  background: var(--c-surface);
  border: 1px solid var(--c-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
}
.detalle-head { padding: 1.5rem; border-bottom: 1px solid var(--c-border); background: var(--c-accent-soft); }
.detalle-titulo { font-size: clamp(1.5rem, 4vw, 2.25rem); font-weight: 700; margin: 0.75rem 0 0.5rem; overflow-wrap: anywhere; color: var(--c-ink); }
.detalle-descripcion { color: var(--c-ink); margin: 0 0 0.75rem; overflow-wrap: anywhere; white-space: pre-line; }
.detalle-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0; color: var(--c-ink-2); }
.detalle-body { padding: 1.5rem; }
.detalle-resultados { font-size: 1.375rem; font-weight: 700; margin: 1.5rem 0 1rem; }
.flex-none { flex: none; }
@media (min-width: 768px) {
  .detalle-head, .detalle-body { padding: 2rem; }
}
</style>
