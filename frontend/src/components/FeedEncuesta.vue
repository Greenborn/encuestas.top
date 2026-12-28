<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import EncuestaCard from '@/components/EncuestaCard.vue'
import comentariosService from '@/services/comentariosService'
import { isAuthenticated, getSSOLoginUrl } from '@/session/sso'

// Una card del inicio en celular, con un adelanto de sus comentarios del mismo alto
const props = defineProps({ encuesta: { type: Object, required: true } })
const emit = defineEmits(['ver-detalle', 'votar'])

const route = useRoute()
const modo = computed(() => props.encuesta.comentarios)
const logueado = ref(isAuthenticated())
const requiereIngreso = ref(false)
const pideIngreso = computed(() => modo.value === 'registrados' && (!logueado.value || requiereIngreso.value))

const raiz = ref(null)
const comentarios = ref(null) // null: todavía sin cargar
const error = ref(false)
let pidiendo = false
let visto = false
let vigente = 0
let observador = null

const cargar = async () => {
  if (pidiendo || modo.value === 'no' || pideIngreso.value) return
  pidiendo = true
  error.value = false
  const actual = vigente
  try {
    const res = await comentariosService.listar(props.encuesta.id_encuesta)
    if (actual !== vigente) return
    requiereIngreso.value = !!res.requiere_ingreso
    comentarios.value = res.comentarios.filter((c) => !c.marcador && !c.oculto)
  } catch {
    if (actual === vigente) error.value = true
  } finally {
    if (actual === vigente) pidiendo = false
  }
}

const alSalir = () => {
  vigente++
  pidiendo = false
  logueado.value = isAuthenticated()
  comentarios.value = null
  error.value = false
  if (visto) cargar()
}

const ingresar = () => {
  localStorage.setItem('encuestas_top_return_url', route.fullPath)
  window.location.href = getSSOLoginUrl()
}

const fecha = (v) => new Date(v).toLocaleDateString('es-AR', { dateStyle: 'short' })

// Los comentarios se piden recién cuando la card entra en pantalla
onMounted(() => {
  if (modo.value === 'no') return
  observador = new IntersectionObserver((entradas) => {
    if (!entradas.some((e) => e.isIntersecting)) return
    visto = true
    observador.disconnect()
    cargar()
  })
  observador.observe(raiz.value)
  window.addEventListener('app_encuestas_logout', alSalir)
})
onBeforeUnmount(() => {
  vigente++
  observador?.disconnect()
  window.removeEventListener('app_encuestas_logout', alSalir)
})
</script>

<template>
  <div ref="raiz" class="feed-item">
    <EncuestaCard :encuesta="encuesta" @ver-detalle="emit('ver-detalle', $event)" @votar="emit('votar', $event)" />

    <div v-if="modo !== 'no'" class="feed-comentarios">
      <section class="feed-comentarios-caja" :aria-label="`Comentarios de ${encuesta.titulo}`">
        <h4 class="feed-comentarios-titulo">Comentarios</h4>
        <div class="feed-comentarios-cuerpo">
          <template v-if="pideIngreso">
            <p>Los comentarios solo se ven ingresando con Google.</p>
            <button type="button" class="btn btn-primary" @click="ingresar">Ingresar con Google</button>
          </template>
          <div v-else-if="error" role="alert">
            <p>No pudimos cargar los comentarios.</p>
            <button type="button" class="btn btn-outline-primary" @click="cargar">Reintentar</button>
          </div>
          <p v-else-if="!comentarios" role="status">Cargando comentarios…</p>
          <p v-else-if="!comentarios.length">Todavía no hay comentarios.</p>
          <ul v-else class="feed-lista">
            <li v-for="c in comentarios" :key="c.id">
              <p class="feed-autor"><strong>{{ c.autor }}</strong> · {{ fecha(c.fecha) }}</p>
              <p class="feed-texto">{{ c.texto }}</p>
            </li>
          </ul>
        </div>
        <router-link :to="`/encuestas/${encuesta.id_encuesta}`" class="feed-todos">Ver todos los comentarios</router-link>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* Filas 1fr: la de comentarios mide lo mismo que la card, porque su contenido (absoluto) no suma alto */
.feed-item { display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: 1fr; gap: 0.5rem; }
.feed-comentarios { position: relative; }
.feed-comentarios-caja {
  position: absolute; inset: 0; display: flex; flex-direction: column; padding: 1rem 1.25rem 0.25rem;
  background: var(--c-surface); border: 1px solid var(--c-border); border-radius: var(--radius);
}
.feed-comentarios-titulo { font-size: 1rem; font-weight: 700; margin-bottom: 0.75rem; }
.feed-comentarios-cuerpo { flex: 1; min-height: 0; overflow: hidden; color: var(--c-ink-2); }
.feed-lista { list-style: none; margin: 0; padding: 0; }
.feed-lista li { margin-bottom: 0.75rem; }
.feed-lista p { margin: 0; overflow-wrap: anywhere; }
.feed-autor { font-size: 0.875rem; }
.feed-texto { color: var(--c-ink); white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 4; line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.feed-todos { min-height: 44px; line-height: 44px; text-align: center; border-top: 1px solid var(--c-border); }
</style>
