<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { AlertCircle } from 'lucide-vue-next'
import LoadingState from '@/components/ui/LoadingState.vue'
import PortadaEncuesta from '@/components/ui/PortadaEncuesta.vue'
import ConfirmarVotoModal from './ConfirmarVotoModal.vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import encuestasService from '@/services/encuestasService'
import { isAuthenticated } from '@/session/sso'
import { esModoGoogle, esModoInvitacion, TEXTO_ANON_VOTAR, TEXTO_INVITACION_VOTAR } from '@/utils/helpers'
import { mensajeError, codigoError } from '@/utils/errores'

// Cuerpo de modal: parametros = { encuesta, invitacion, onVotoExitoso, onRefrescar }
const pp = defineProps({
  parametros: { type: Object, required: true }
})
const { mostrar_modal, ocultar_modal } = useModal()
const props = {
  get encuesta() { return pp.parametros.encuesta },
  get invitacion() { return pp.parametros.invitacion || '' }
}
const encuesta = computed(() => pp.parametros.encuesta)
const cerrar = () => ocultar_modal(pp.parametros._modal_cod)

const DEFINITIVOS = ['ALREADY_VOTED', 'ALREADY_VOTED_IP', 'IP_BLOCKED', 'POLL_FINISHED', 'POLL_NOT_FOUND', 'INVITATION_INVALID', 'ANON_DISABLED', 'ANON_STORAGE_BLOCKED']
const esGoogle = computed(() => esModoGoogle(props.encuesta.modo))
const pideIngreso = computed(() => esGoogle.value && !isAuthenticated())
const porInvitacion = computed(() => esModoInvitacion(props.encuesta.modo))

const opciones = ref([])
const opcionSeleccionada = ref(null)
const loading = ref(false)
const loadingOpciones = ref(true)
const errorCarga = ref(null)
const errorVoto = ref(null)
const rechazoDefinitivo = ref(false)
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
  // El voto pendiente tras el login existe solo para encuestas con Google
  if (esGoogle.value && !isAuthenticated()) {
    localStorage.setItem('encuestas_top_voto_pendiente', JSON.stringify({
      id_encuesta: props.encuesta.id_encuesta,
      id_opcion: opcionSeleccionada.value
    }))
    localStorage.setItem('encuestas_top_return_id', props.encuesta.id_encuesta)
    localStorage.setItem('encuestas_top_return_url', `/encuestas/${props.encuesta.id_encuesta}`)
    router.push('/login')
    return
  }
  mostrar_modal(ConfirmarVotoModal, 'Confirmá tu voto', {
    opcion: opcionElegida.value,
    onConfirm: confirmarVoto,
    onCancel: () => {}
  }, { size: 'sm' })
}

const confirmarVoto = async () => {
  if (loading.value) return
  loading.value = true
  errorVoto.value = null
  try {
    await encuestasService.votar(props.encuesta.id_encuesta, {
      id_opcion: opcionSeleccionada.value,
      ...(porInvitacion.value ? { invitacion: props.invitacion } : {})
    }, { anonimo: !esGoogle.value && !porInvitacion.value })
    // localStorage puede estar bloqueado: el voto ya se registró, no debe mostrarse como error
    try { localStorage.removeItem('encuestas_top_voto_pendiente') } catch { /* sin almacenamiento */ }
    cerrar()
    pp.parametros.onVotoExitoso?.()
  } catch (err) {
    const codigo = codigoError(err)
    errorVoto.value = mensajeError(err, 'No pudimos registrar tu voto. Intentá de nuevo en un momento.')
    rechazoDefinitivo.value = DEFINITIVOS.includes(codigo)
    if (codigo === 'ALREADY_VOTED' || codigo === 'POLL_FINISHED') pp.parametros.onRefrescar?.()
    if (codigo === 'OPTION_NOT_FOUND') {
      opcionSeleccionada.value = null
      cargarOpciones()
    }
  } finally {
    loading.value = false
  }
}

onMounted(cargarOpciones)
</script>

<template>
  <div>
    <PortadaEncuesta :nombre="encuesta.portada" :recorte="encuesta.portada_recorte" class="mb-3" />
    <h3 class="vm-pregunta">{{ encuesta.titulo }}</h3>
    <p v-if="encuesta.descripcion" class="vm-descripcion">{{ encuesta.descripcion }}</p>

    <p v-if="!esGoogle && !porInvitacion" class="vm-aviso">{{ TEXTO_ANON_VOTAR }}</p>
    <p v-if="porInvitacion" class="vm-aviso">{{ TEXTO_INVITACION_VOTAR }}</p>

    <p v-if="pideIngreso" class="vm-aviso">Para votar necesitás ingresar con Google. Te llevamos y volvés a esta encuesta.</p>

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

    <p class="form-text mt-3 mb-0">Al votar se registra tu dirección IP para evitar abusos; no se muestra en el sitio. <a href="/politica-privacidad.html" target="_blank" rel="noopener">Privacidad</a>.</p>

    <div class="vm-footer">
      <button type="button" class="btn btn-outline-secondary" :disabled="loading" @click="cerrar">Cancelar</button>
      <button
        type="submit"
        form="votar-form"
        class="btn btn-primary"
        :disabled="loading || !opcionSeleccionada || loadingOpciones || !!errorCarga || rechazoDefinitivo"
      >
        <span v-if="loading" class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
        {{ loading ? 'Enviando voto' : pideIngreso ? 'Ingresar y votar' : 'Votar' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.vm-footer { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
.vm-pregunta { font-size: 1.1rem; margin-bottom: 0.5rem; overflow-wrap: anywhere; }
.vm-descripcion { color: var(--c-ink-2); margin-bottom: 1rem; overflow-wrap: anywhere; }
.vm-aviso { color: var(--c-ink-2); font-size: 0.9375rem; margin-bottom: 1rem; }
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
