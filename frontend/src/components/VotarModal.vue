<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { AlertCircle } from 'lucide-vue-next'
import BaseModal from '@/components/ui/BaseModal.vue'
import LoadingState from '@/components/ui/LoadingState.vue'
import ConfirmarVotoModal from './ConfirmarVotoModal.vue'
import encuestasService from '@/services/encuestasService'
import { isAuthenticated } from '@/session/sso'

const props = defineProps({
  encuesta: {
    type: Object,
    required: true
  }
})

const emit = defineEmits(['close', 'voto-exitoso'])

const MENSAJES = {
  ALREADY_VOTED: 'Ya votaste en esta encuesta.',
  POLL_FINISHED: 'Esta encuesta ya finalizó, no se puede votar.',
  POLL_NOT_FOUND: 'No encontramos esta encuesta.',
  OPTION_NOT_FOUND: 'Esa opción ya no está disponible. Elegí otra.'
}
const DEFINITIVOS = ['ALREADY_VOTED', 'POLL_FINISHED', 'POLL_NOT_FOUND']

const opciones = ref([])
const opcionSeleccionada = ref(null)
const loading = ref(false)
const loadingOpciones = ref(true)
const errorCarga = ref(null)
const errorVoto = ref(null)
const rechazoDefinitivo = ref(false)
const showConfirmarModal = ref(false)
const router = useRouter()

const opcionElegida = computed(() => opciones.value.find(o => o.id_opcion === opcionSeleccionada.value))

const cargarOpciones = async () => {
  loadingOpciones.value = true
  errorCarga.value = null
  try {
    const data = await encuestasService.getOpciones(props.encuesta.id_encuesta)
    opciones.value = data.data.opciones || []
  } catch (err) {
    errorCarga.value = 'No pudimos cargar las opciones. Revisá tu conexión e intentá de nuevo.'
  } finally {
    loadingOpciones.value = false
  }
}

const handleVotar = () => {
  if (!opcionSeleccionada.value || loading.value || rechazoDefinitivo.value) return
  errorVoto.value = null
  // Sin sesión: guardar voto pendiente y pasar por el login
  if (!isAuthenticated()) {
    localStorage.setItem('encuestas_top_voto_pendiente', JSON.stringify({
      id_encuesta: props.encuesta.id_encuesta,
      id_opcion: opcionSeleccionada.value
    }))
    localStorage.setItem('encuestas_top_return_id', props.encuesta.id_encuesta)
    localStorage.setItem('encuestas_top_return_url', `/encuestas/${props.encuesta.id_encuesta}`)
    router.push('/login')
    return
  }
  showConfirmarModal.value = true
}

const confirmarVoto = async () => {
  showConfirmarModal.value = false
  if (loading.value) return
  loading.value = true
  errorVoto.value = null
  try {
    await encuestasService.votar(props.encuesta.id_encuesta, {
      id_opcion: opcionSeleccionada.value
    })
    localStorage.removeItem('encuestas_top_voto_pendiente')
    emit('voto-exitoso')
  } catch (err) {
    const codigo = err.response?.data?.error
    errorVoto.value = MENSAJES[codigo] || 'No pudimos registrar tu voto. Intentá de nuevo en un momento.'
    rechazoDefinitivo.value = DEFINITIVOS.includes(codigo)
    if (codigo === 'OPTION_NOT_FOUND') {
      opcionSeleccionada.value = null
      cargarOpciones()
    }
  } finally {
    loading.value = false
  }
}

// Cancelar la confirmación vuelve a la selección
const cancelarConfirmacion = () => {
  showConfirmarModal.value = false
}

onMounted(cargarOpciones)
</script>

<template>
  <BaseModal :title="`Votar: ${encuesta.titulo}`" :busy="loading" @close="emit('close')">
    <p v-if="encuesta.descripcion" class="vm-descripcion">{{ encuesta.descripcion }}</p>

    <LoadingState v-if="loadingOpciones" text="Cargando opciones" />

    <div v-else-if="errorCarga" class="alert alert-danger" role="alert">
      <p class="mb-2">{{ errorCarga }}</p>
      <button type="button" class="btn btn-outline-primary btn-sm" @click="cargarOpciones">Reintentar</button>
    </div>

    <form v-else id="votar-form" @submit.prevent="handleVotar">
      <fieldset class="vm-fieldset" :disabled="loading">
        <legend class="vm-legend">Elegí tu opción</legend>
        <label
          v-for="opcion in opciones"
          :key="opcion.id_opcion"
          class="vm-opcion"
          :class="{ 'vm-selected': opcionSeleccionada === opcion.id_opcion }"
        >
          <input
            v-model="opcionSeleccionada"
            class="vm-radio"
            type="radio"
            name="opcion"
            :value="opcion.id_opcion"
          >
          <span class="vm-dot" :style="{ backgroundColor: opcion.color }" aria-hidden="true"></span>
          <span class="vm-texto">{{ opcion.texto_opcion }}</span>
        </label>
      </fieldset>
      <div v-if="errorVoto" class="alert alert-danger d-flex gap-2 mt-3 mb-0" role="alert">
        <AlertCircle :size="20" class="flex-none" aria-hidden="true" />
        <span>{{ errorVoto }}</span>
      </div>
    </form>

    <template #footer>
      <button type="button" class="btn btn-outline-secondary" :disabled="loading" @click="emit('close')">Cancelar</button>
      <button
        type="submit"
        form="votar-form"
        class="btn btn-primary"
        :disabled="loading || !opcionSeleccionada || loadingOpciones || !!errorCarga || rechazoDefinitivo"
      >
        <span v-if="loading" class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
        {{ loading ? 'Enviando voto' : 'Votar' }}
      </button>
    </template>
  </BaseModal>

  <ConfirmarVotoModal
    v-if="showConfirmarModal && opcionElegida"
    :opcion="opcionElegida"
    @confirm="confirmarVoto"
    @cancel="cancelarConfirmacion"
  />
</template>

<style scoped>
.vm-descripcion { color: var(--c-ink-2); margin-bottom: 1rem; overflow-wrap: anywhere; }
.vm-fieldset { border: 0; padding: 0; margin: 0; min-width: 0; display: flex; flex-direction: column; gap: 0.5rem; }
.vm-legend { font-size: 1rem; font-weight: 600; margin-bottom: 0.5rem; padding: 0; float: none; width: auto; }
.vm-opcion {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 44px;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--c-border);
  border-radius: var(--radius);
  background: var(--c-surface);
  cursor: pointer;
}
.vm-opcion:hover { border-color: var(--c-accent); background: var(--c-accent-soft); }
.vm-opcion.vm-selected { border-color: var(--c-primary); background: var(--c-accent-soft); }
.vm-opcion:has(.vm-radio:focus-visible) { outline: 2px solid var(--c-primary); outline-offset: 2px; }
.vm-radio { flex: none; width: 1.15rem; height: 1.15rem; margin: 0; accent-color: var(--c-primary); }
.vm-dot { flex: none; width: 14px; height: 14px; border-radius: 50%; }
.vm-texto { color: var(--c-ink); overflow-wrap: anywhere; }
</style>
