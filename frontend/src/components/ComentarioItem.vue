<script setup>
import { ref, inject } from 'vue'
import { mensajeError } from '@/utils/errores'
import PedirDatos from '@/components/PedirDatos.vue'

defineOptions({ name: 'ComentarioItem' })

const props = defineProps({
  comentario: { type: Object, required: true },
  respondeA: { type: String, default: '' }
})

// Después de este nivel no se suma sangría, para que el hilo entre en celulares
const MAX_SANGRIA = 5

const { datos, logueado, enviar, cargarRespuestas, borrar, denunciar, ingresar, fecha } = inject('hilo')
const respondiendo = ref(false)
const texto = ref('')
const acepta = ref(false)
const ocupado = ref(false)
const error = ref('')

const conEspera = async (fn) => {
  if (ocupado.value) return
  ocupado.value = true
  error.value = ''
  try {
    await fn()
  } catch (err) {
    error.value = mensajeError(err)
  }
  ocupado.value = false
}

const responder = () => {
  if (!logueado.value) return ingresar()
  respondiendo.value = !respondiendo.value
}

const publicar = () => conEspera(async () => {
  await enviar(texto.value, acepta.value, props.comentario)
  texto.value = ''
  respondiendo.value = false
})

const verRespuestas = () => conEspera(() => cargarRespuestas(props.comentario))
</script>

<template>
  <li class="com-item" :data-id="comentario.id">
    <p v-if="comentario.marcador" class="com-marcador">Comentario no disponible.</p>
    <template v-else>
      <p class="com-cab"><strong>{{ comentario.autor }}</strong> <span>{{ fecha(comentario.fecha) }}</span></p>
      <p v-if="respondeA && comentario.nivel > MAX_SANGRIA" class="com-a">En respuesta a {{ respondeA }}</p>
      <p v-if="comentario.oculto" class="alert alert-warning py-1 px-2 mb-1">Oculto por moderación (solo lo ves vos): {{ comentario.motivo }}</p>
      <p class="com-texto">{{ comentario.texto }}</p>
      <div class="d-flex gap-3">
        <button v-if="!comentario.oculto && !datos.suspendido && comentario.nivel < datos.max_niveles" type="button"
          class="btn btn-link btn-sm p-0" @click="responder">Responder</button>
        <button v-if="comentario.propio" type="button" class="btn btn-link btn-sm p-0" @click="borrar(comentario)">Eliminar</button>
        <button v-else type="button" class="btn btn-link btn-sm p-0" @click="denunciar(comentario)">Denunciar</button>
      </div>
      <PedirDatos v-if="respondiendo && datos.falta_nombre" class="my-2" />
      <form v-else-if="respondiendo" class="my-2" @submit.prevent="publicar">
        <label class="form-label" :for="`com-resp-${comentario.id}`">Tu respuesta a {{ comentario.autor }}</label>
        <textarea :id="`com-resp-${comentario.id}`" v-model="texto" class="form-control" rows="2" :maxlength="datos.max_caracteres" required></textarea>
        <p class="form-text">Se publica con el nombre de tu cuenta de Google. Registramos fecha, cuenta y dirección IP.</p>
        <div v-if="!datos.acepto_reglamento" class="form-check mb-2">
          <input :id="`com-acepta-${comentario.id}`" v-model="acepta" type="checkbox" class="form-check-input" required>
          <label :for="`com-acepta-${comentario.id}`" class="form-check-label">
            Tengo 18 años o más, leí y acepto el
            <a href="/reglamento.html" target="_blank" rel="noopener">reglamento</a>, incluido el tratamiento de mis datos.
          </label>
        </div>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="ocupado || !texto.trim()">
          {{ ocupado ? 'Publicando…' : 'Publicar respuesta' }}
        </button>
      </form>
    </template>

    <div v-if="error" class="alert alert-danger py-1 px-2 mt-1 mb-0" role="alert">{{ error }}</div>

    <button v-if="!comentario.abierto && comentario.respuestas" type="button" class="btn btn-link btn-sm p-0 mt-1"
      :disabled="ocupado" @click="verRespuestas">Ver respuestas ({{ comentario.respuestas }})</button>
    <ul v-if="comentario.hijos.length" class="com-hijos" :class="{ 'com-sangria': comentario.nivel < MAX_SANGRIA }">
      <ComentarioItem v-for="h in comentario.hijos" :key="h.id" :comentario="h" :responde-a="comentario.autor || ''" />
    </ul>
    <button v-if="comentario.abierto && comentario.hayMas" type="button" class="btn btn-link btn-sm p-0 mt-1"
      :disabled="ocupado" @click="verRespuestas">Ver más respuestas</button>
  </li>
</template>

<style scoped>
.com-item { padding-top: 0.75rem; border-top: 1px solid var(--c-border); }
.com-item + .com-item { margin-top: 0.75rem; }
.com-cab { margin: 0 0 0.25rem; }
.com-cab span { color: var(--c-ink-2); font-size: 0.875rem; margin-left: 0.5rem; }
.com-a, .com-marcador { color: var(--c-ink-2); font-size: 0.875rem; margin: 0 0 0.25rem; }
.com-marcador { font-style: italic; }
.com-texto { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
.com-hijos { list-style: none; padding: 0; margin: 0.75rem 0 0; }
.com-sangria { padding-left: 0.875rem; border-left: 2px solid var(--c-border); }
</style>
