<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import aportesService from '@/services/aportesService'
import EditarOpcionModal from '@/components/EditarOpcionModal.vue'
import DefinirApodo from '@/components/DefinirApodo.vue'
import { isAuthenticated, getSSOLoginUrl } from '@/session/sso'
import { mensajeError } from '@/utils/errores'

const props = defineProps({
  encuesta: { type: Object, required: true },
  invitacion: { type: String, default: '' },
  cerrada: { type: Boolean, default: false }
})
const emit = defineEmits(['cambio'])

const route = useRoute()
const { mostrar_modal, mostrar_confirm } = useModal()
const texto = ref('')
const acepta = ref(false)
const enviando = ref(false)
const error = ref('')

const logueado = computed(() => isAuthenticated())
const aporte = computed(() => props.encuesta.aporte)
// Propuestas que el creador todavía no resolvió
const pendientes = computed(() => props.encuesta.aportes_pendientes || [])
const ESTADOS = {
  pendiente: 'Está esperando que quien creó la encuesta la apruebe.',
  aprobada: 'Fue aprobada.',
  rechazada: 'No fue aprobada.'
}

watch(() => props.encuesta.id_encuesta, () => {
  texto.value = ''
  acepta.value = false
  error.value = ''
})

// El apodo se puede elegir acá o en los comentarios de la misma página
const conApodo = () => { if (aporte.value?.falta_apodo) emit('cambio') }
onMounted(() => window.addEventListener('encuestas_top_apodo', conApodo))
onBeforeUnmount(() => window.removeEventListener('encuestas_top_apodo', conApodo))

const accion = async (fn) => {
  error.value = ''
  try {
    await fn()
  } catch (err) {
    error.value = mensajeError(err)
  }
  emit('cambio')
}

const sumar = async () => {
  if (enviando.value) return
  enviando.value = true
  await accion(async () => {
    await aportesService.sumar(props.encuesta.id_encuesta, {
      texto_opcion: texto.value,
      acepta_reglamento: acepta.value ? aporte.value.version_reglamento : undefined
    }, { invitacion: props.invitacion })
    texto.value = ''
  })
  enviando.value = false
}

const configurar = (evento) => accion(() => aportesService.configurar(props.encuesta.id_encuesta, evento.target.checked))
const aprobar = (p) => accion(() => aportesService.aprobar(props.encuesta.id_encuesta, p.id))
const rechazar = (p) => mostrar_confirm({
  title: 'Rechazar opción',
  text: `"${p.texto_opcion}" no se va a publicar y quien la propuso no podrá proponer otra en esta encuesta.`,
  texto_plano: true,
  severity_confirmar: 'danger',
  confirmar_accion: () => accion(() => aportesService.rechazar(props.encuesta.id_encuesta, p.id))
})
const editar = (propuesta) => mostrar_modal(EditarOpcionModal, 'Editar opción propuesta', {
  idEncuesta: props.encuesta.id_encuesta,
  propuesta,
  onAprobada: () => emit('cambio')
})

const ingresar = () => {
  localStorage.setItem('encuestas_top_return_url', route.fullPath)
  window.location.href = getSSOLoginUrl()
}
</script>

<template>
  <div>
    <div v-if="error" class="alert alert-danger" role="alert">{{ error }}</div>

    <template v-if="encuesta.es_propietario">
      <section v-if="pendientes.length" class="alert alert-warning" aria-labelledby="aportes-titulo">
        <h2 id="aportes-titulo" class="h6 fw-bold">
          {{ pendientes.length === 1 ? 'Te propusieron una opción' : `Te propusieron ${pendientes.length} opciones` }}
        </h2>
        <p class="mb-2">{{ cerrada ? 'La encuesta ya cerró y no se pueden aprobar.' : 'Nadie las ve hasta que las apruebes. Te sugerimos revisar el texto y editarlo si hace falta.' }}</p>
        <ul class="aportes-lista">
          <li v-for="p in pendientes" :key="p.id">
            <span class="aportes-texto">{{ p.texto_opcion }}</span>
            <span class="d-flex flex-wrap gap-2">
              <button v-if="!cerrada" type="button" class="btn btn-primary btn-sm" :aria-label="`Aprobar la opción ${p.texto_opcion}`" @click="aprobar(p)">Aprobar</button>
              <button v-if="!cerrada" type="button" class="btn btn-outline-primary btn-sm" :aria-label="`Editar la opción ${p.texto_opcion}`" @click="editar(p)">Editar</button>
              <button type="button" class="btn btn-outline-danger btn-sm" :aria-label="`Rechazar la opción ${p.texto_opcion}`" @click="rechazar(p)">Rechazar</button>
            </span>
          </li>
        </ul>
      </section>

      <div v-if="!cerrada" class="form-check mb-3">
        <input id="aportes-abiertas" type="checkbox" class="form-check-input" :checked="!!encuesta.opciones_abiertas" @change="configurar">
        <label for="aportes-abiertas" class="form-check-label">Permitir que usuarios registrados propongan opciones</label>
      </div>
    </template>

    <p v-else-if="aporte?.propia" class="alert alert-secondary aportes-propia" role="status">
      Propusiste «{{ aporte.propia.texto_opcion }}». {{ ESTADOS[aporte.propia.estado] }}
    </p>

    <template v-else-if="aporte && !cerrada">
      <div v-if="!logueado" class="alert alert-secondary d-flex flex-wrap justify-content-between align-items-center gap-2">
        <span>¿Falta una opción? Ingresá con Google para proponerla.</span>
        <button type="button" class="btn btn-outline-primary btn-sm" @click="ingresar">Ingresar con Google</button>
      </div>
      <p v-else-if="aporte.suspendido" class="alert alert-warning">
        Tu cuenta no puede publicar por incumplir el <a href="/reglamento.html" target="_blank" rel="noopener">reglamento</a>.
      </p>
      <DefinirApodo v-else-if="aporte.falta_apodo" class="mb-3" />
      <form v-else class="mb-3" @submit.prevent="sumar">
        <label for="aporte-texto" class="form-label">¿Falta una opción? Proponela</label>
        <div class="input-group">
          <input id="aporte-texto" v-model="texto" type="text" class="form-control" maxlength="255" required>
          <button type="submit" class="btn btn-outline-primary" :disabled="enviando || !texto.trim()">
            {{ enviando ? 'Enviando…' : 'Proponer' }}
          </button>
        </div>
        <p class="form-text">Podés proponer una sola. Se publica si la aprueba quien creó la encuesta, que puede editarla. Registramos fecha, cuenta y dirección IP.</p>
        <div v-if="!aporte.acepto_reglamento" class="form-check">
          <input id="aporte-acepta" v-model="acepta" type="checkbox" class="form-check-input" required>
          <label for="aporte-acepta" class="form-check-label">
            Tengo 18 años o más, leí y acepto el
            <a href="/reglamento.html" target="_blank" rel="noopener">reglamento</a>, incluido el tratamiento de mis datos.
          </label>
        </div>
      </form>
    </template>
  </div>
</template>

<style scoped>
.aportes-lista { list-style: none; padding: 0; margin: 0; }
.aportes-lista li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.5rem; padding: 0.5rem 0; }
.aportes-propia { overflow-wrap: anywhere; }
.aportes-texto { overflow-wrap: anywhere; font-weight: 600; }
</style>
