<script setup>
import { ref, computed, watch, provide, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import comentariosService from '@/services/comentariosService'
import DenunciaModal from '@/components/DenunciaModal.vue'
import ComentarioItem from '@/components/ComentarioItem.vue'
import DefinirApodo from '@/components/DefinirApodo.vue'
import { isAuthenticated, getSSOLoginUrl } from '@/session/sso'
import { mensajeError } from '@/utils/errores'

const props = defineProps({
  idEncuesta: { type: [Number, String], required: true },
  invitacion: { type: String, default: '' }
})

const route = useRoute()
const { mostrar_modal, mostrar_confirm } = useModal()
const datos = ref(null)
const logueado = ref(isAuthenticated())
const texto = ref('')
const acepta = ref(false)
// Raíz del árbol: misma forma que la lista de respuestas de cada comentario
const raiz = ref({ hijos: [], cursor: null, hayMas: false })
// Scroll infinito de los comentarios raíz
const centinela = ref(null)
const cargandoMas = ref(false)
const falloMas = ref(false)
let observador = null
const enviando = ref(false)
const conApodo = () => { if (datos.value) datos.value.falta_apodo = false }
const error = ref('')
let seq = 0

const activos = computed(() => datos.value && datos.value.modo !== 'no')

const nodo = (c) => ({ ...c, hijos: [], cursor: null, hayMas: c.respuestas > 0, abierto: false })

// Suma una tanda sin repetir lo que se publicó en esta sesión
const sumarTanda = (lista, res, orden) => {
  const nuevos = res.comentarios.filter((c) => !lista.hijos.some((h) => h.id === c.id)).map(nodo)
  lista.hijos = [...lista.hijos, ...nuevos].sort(orden)
  lista.cursor = res.comentarios.at(-1)?.id ?? lista.cursor
  lista.hayMas = res.hay_mas
}
const masNuevos = (a, b) => b.id - a.id
const masAntiguos = (a, b) => a.id - b.id

const cargar = async () => {
  const actual = ++seq
  logueado.value = isAuthenticated()
  try {
    const res = await comentariosService.listar(props.idEncuesta, { invitacion: props.invitacion })
    if (actual !== seq) return
    datos.value = res
    raiz.value = { hijos: [], cursor: null, hayMas: false }
    cargandoMas.value = falloMas.value = false
    if (res.modo !== 'no') sumarTanda(raiz.value, res, masNuevos)
    observar()
  } catch (err) {
    if (actual === seq) error.value = mensajeError(err, 'No pudimos cargar los comentarios.')
  }
}

const verMas = async () => {
  if (cargandoMas.value || !raiz.value.hayMas) return
  cargandoMas.value = true
  falloMas.value = false
  const lista = raiz.value
  try {
    const res = await comentariosService.listar(props.idEncuesta, { cursor: lista.cursor, invitacion: props.invitacion })
    if (lista !== raiz.value) return
    sumarTanda(lista, res, masNuevos)
  } catch {
    // Con el fallo a la vista se quita el centinela: se reintenta solo con el botón
    if (lista === raiz.value) falloMas.value = true
  }
  if (lista !== raiz.value) return
  cargandoMas.value = false
  observar()
}

// El observador avisa solo cuando cambia la intersección: al volver a observar, si el centinela
// sigue a la vista, pide la tanda que sigue
const observar = async () => {
  await nextTick()
  observador?.disconnect()
  if (centinela.value) observador?.observe(centinela.value)
}
watch(centinela, observar)

const cargarRespuestas = async (c) => {
  const res = await comentariosService.listar(props.idEncuesta, { padre: c.id, cursor: c.cursor, invitacion: props.invitacion })
  sumarTanda(c, res, masAntiguos)
  c.abierto = true
}

// Publica y agrega el comentario en su lugar, sin plegar lo que ya estaba desplegado
const enviar = async (cuerpo, aceptaReglamento, padre) => {
  const version = aceptaReglamento ? datos.value.version_reglamento : undefined
  const nuevo = nodo(await comentariosService.publicar(props.idEncuesta, cuerpo, version, padre?.id, props.invitacion))
  datos.value.acepto_reglamento = true
  datos.value.total++
  if (!padre) raiz.value.hijos.unshift(nuevo)
  else {
    padre.hijos.push(nuevo)
    padre.respuestas++
    padre.abierto = true
  }
}

// Quita del árbol un comentario borrado; si tiene respuestas queda el marcador
const quitar = (lista, id) => {
  const i = lista.hijos.findIndex((h) => h.id === id)
  if (i >= 0) {
    const c = lista.hijos[i]
    if (c.respuestas) Object.assign(c, { marcador: true, autor: undefined, texto: undefined, fecha: undefined, propio: false, oculto: false, motivo: undefined })
    else {
      lista.hijos.splice(i, 1)
      if (lista.respuestas) lista.respuestas--
    }
    return true
  }
  return lista.hijos.some((h) => {
    if (!quitar(h, id)) return false
    // Un marcador que se quedó sin respuestas tampoco se muestra
    if (h.marcador && !h.respuestas) {
      lista.hijos.splice(lista.hijos.indexOf(h), 1)
      if (lista.respuestas) lista.respuestas--
    }
    return true
  })
}

const accion = async (fn) => {
  error.value = ''
  try {
    await fn()
  } catch (err) {
    error.value = mensajeError(err)
  }
}

const publicar = async () => {
  if (enviando.value) return
  enviando.value = true
  await accion(async () => {
    await enviar(texto.value, acepta.value)
    texto.value = ''
  })
  enviando.value = false
}

const borrar = (c) => mostrar_confirm({
  title: 'Eliminar comentario',
  text: 'Deja de mostrarse. Se conserva en el registro legal, como explica el reglamento.',
  texto_plano: true,
  severity_confirmar: 'danger',
  confirmar_accion: () => accion(async () => {
    await comentariosService.eliminar(props.idEncuesta, c.id)
    datos.value.total--
    quitar(raiz.value, c.id)
  })
})

const denunciar = (c) => mostrar_modal(DenunciaModal, 'Denunciar comentario', { idEncuesta: props.idEncuesta, idComentario: c.id })
const configurar = (evento) => accion(async () => {
  await comentariosService.configurar(props.idEncuesta, evento.target.value)
  await cargar()
})

const ingresar = () => {
  localStorage.setItem('encuestas_top_return_url', route.fullPath)
  window.location.href = getSSOLoginUrl()
}

const fecha = (v) => new Date(v).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })

watch(() => props.idEncuesta, () => { datos.value = null; texto.value = ''; error.value = ''; cargar() })
provide('hilo', { datos, logueado, enviar, cargarRespuestas, borrar, denunciar, ingresar, fecha })

onMounted(() => {
  observador = new IntersectionObserver((entradas) => { if (entradas.some((e) => e.isIntersecting)) verMas() }, { rootMargin: '200px' })
  cargar()
  window.addEventListener('app_encuestas_logout', cargar)
  window.addEventListener('encuestas_top_apodo', conApodo)
})
onBeforeUnmount(() => {
  seq++
  observador?.disconnect()
  window.removeEventListener('app_encuestas_logout', cargar)
  window.removeEventListener('encuestas_top_apodo', conApodo)
})
</script>

<template>
  <section v-if="datos && !datos.requiere_invitacion && (activos || datos.puede_configurar)" class="comentarios" aria-labelledby="com-titulo">
    <h2 id="com-titulo">Comentarios<span v-if="activos"> ({{ datos.total }})</span></h2>

    <div v-if="datos.puede_configurar" class="mb-3">
      <label class="form-label" for="com-modo">Quién puede leer los comentarios</label>
      <select id="com-modo" class="form-select com-modo" :value="datos.modo" @change="configurar">
        <option value="no">Sin comentarios</option>
        <option value="publicos">Públicos: cualquiera puede leerlos</option>
        <option value="registrados">Ocultos: solo quienes ingresan</option>
      </select>
    </div>

    <div v-if="error" class="alert alert-danger" role="alert">{{ error }}</div>

    <template v-if="activos">
      <div v-if="datos.requiere_ingreso || !logueado" class="alert alert-info d-flex flex-wrap justify-content-between align-items-center gap-2">
        <span>{{ datos.requiere_ingreso ? 'Los comentarios solo se ven ingresando con Google.' : 'Para comentar ingresá con Google.' }}</span>
        <button type="button" class="btn btn-primary" @click="ingresar">Ingresar con Google</button>
      </div>
      <p v-else-if="datos.suspendido" class="alert alert-warning">
        Tu cuenta no puede comentar: {{ datos.motivo_suspension }}.
        <a href="/reglamento.html#descargo" target="_blank" rel="noopener">Cómo presentar un descargo</a>.
      </p>
      <DefinirApodo v-else-if="datos.falta_apodo" class="mb-3" />
      <form v-else class="mb-4" @submit.prevent="publicar">
        <label class="form-label" for="com-texto">Tu comentario</label>
        <textarea id="com-texto" v-model="texto" class="form-control" rows="3" :maxlength="datos.max_caracteres" required></textarea>
        <p class="form-text">
          Se publica con tu apodo. Registramos fecha, cuenta y dirección IP.
        </p>
        <div v-if="!datos.acepto_reglamento" class="form-check mb-2">
          <input id="com-acepta" v-model="acepta" type="checkbox" class="form-check-input" required>
          <label for="com-acepta" class="form-check-label">
            Tengo 18 años o más, leí y acepto el
            <a href="/reglamento.html" target="_blank" rel="noopener">reglamento</a>, incluido el tratamiento de mis datos.
          </label>
        </div>
        <button type="submit" class="btn btn-primary" :disabled="enviando || !texto.trim()">
          {{ enviando ? 'Publicando…' : 'Publicar' }}
        </button>
      </form>

      <p v-if="!datos.requiere_ingreso && !raiz.hijos.length && !raiz.hayMas" class="text-body-secondary">Todavía no hay comentarios.</p>
      <ul class="com-lista">
        <ComentarioItem v-for="c in raiz.hijos" :key="c.id" :comentario="c" />
      </ul>
      <div v-if="falloMas" class="alert alert-danger d-flex flex-wrap justify-content-between align-items-center gap-2" role="alert">
        <span>No pudimos cargar más comentarios.</span>
        <button type="button" class="btn btn-outline-secondary btn-sm" @click="verMas">Reintentar</button>
      </div>
      <div v-else-if="raiz.hayMas" ref="centinela" class="com-centinela text-body-secondary" role="status">
        {{ cargandoMas ? 'Cargando…' : '' }}
      </div>
      <p class="form-text"><a href="/reglamento.html" target="_blank" rel="noopener">Reglamento y criterios de moderación</a></p>
    </template>
  </section>
</template>

<style scoped>
.comentarios { margin-top: 2rem; border-top: 1px solid var(--c-border); padding-top: 1.5rem; }
.comentarios h2 { font-size: 1.375rem; font-weight: 700; }
.com-modo { max-width: 24rem; }
.com-lista { list-style: none; padding: 0; }
.com-centinela { min-height: 1.5rem; }
</style>
