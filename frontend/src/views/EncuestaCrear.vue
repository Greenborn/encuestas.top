<script setup>
import { ref, computed, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { Plus, Trash2, Loader2 } from 'lucide-vue-next'
import encuestasService from '@/services/encuestasService'
import { isAuthenticated } from '../session/sso'
import { nextColor, isValidHexColor } from '@/utils/helpers'

const MAX_OPCIONES = 10
const MIN_OPCIONES = 2

const router = useRouter()

const formData = ref({
  titulo: '',
  descripcion: '',
  fecha_finalizacion: '' // formato yyyy-mm-dd
})

let seq = 0
const nuevaOpcion = (usados = []) => ({ uid: ++seq, texto_opcion: '', color: nextColor(usados) })

const opciones = ref([])
opciones.value.push(nuevaOpcion())
opciones.value.push(nuevaOpcion(opciones.value.map(o => o.color)))

const loading = ref(false)
const error = ref(null)
const errors = ref({})
const aviso = ref('')

const puedeAgregar = computed(() => opciones.value.length < MAX_OPCIONES)

const agregarOpcion = async () => {
  if (!puedeAgregar.value) return
  opciones.value.push(nuevaOpcion(opciones.value.map(o => o.color)))
  aviso.value = `Opción ${opciones.value.length} agregada`
  await nextTick()
  document.getElementById(`opcion_${opciones.value[opciones.value.length - 1].uid}`)?.focus()
}

const eliminarOpcion = async (index) => {
  if (opciones.value.length <= MIN_OPCIONES) return
  opciones.value.splice(index, 1)
  aviso.value = 'Opción eliminada'
  await nextTick()
  const destino = opciones.value[Math.min(index, opciones.value.length - 1)]
  document.getElementById(`opcion_${destino.uid}`)?.focus()
}

// Fecha mínima: hoy en hora local (no UTC)
const pad = (n) => String(n).padStart(2, '0')
const hoy = new Date()
const minDate = `${hoy.getFullYear()}-${pad(hoy.getMonth() + 1)}-${pad(hoy.getDate())}`

const validarFormulario = () => {
  const e = {}
  const orden = []
  const falla = (id, msg) => { e[id] = msg; orden.push(id) }

  if (!formData.value.titulo.trim()) falla('titulo', 'Escribí un título para la encuesta.')
  if (!formData.value.descripcion.trim()) falla('descripcion', 'Escribí una descripción.')

  if (!formData.value.fecha_finalizacion) {
    falla('fecha_finalizacion', 'Elegí la fecha de cierre.')
  } else {
    const f = formData.value.fecha_finalizacion
    const fechaCierre = new Date(f.length === 10 ? `${f}T23:59:00` : f)
    if (isNaN(fechaCierre) || fechaCierre <= new Date()) {
      falla('fecha_finalizacion', 'La fecha de cierre tiene que ser futura.')
    }
  }

  opciones.value.forEach((o, i) => {
    if (!o.texto_opcion.trim()) falla(`opcion_${o.uid}`, `Escribí el texto de la opción ${i + 1}.`)
    if (!isValidHexColor(o.color)) falla(`color_${o.uid}`, `El color de la opción ${i + 1} no es válido. Usá el formato #1F4FA3.`)
  })

  errors.value = e
  return orden
}

const handleSubmit = async () => {
  if (loading.value) return
  if (!isAuthenticated()) {
    localStorage.setItem('encuestas_top_return_url', '/encuestas/nueva')
    router.push('/registro-requerido')
    return
  }

  const orden = validarFormulario()
  if (orden.length) {
    await nextTick()
    document.getElementById(orden[0])?.focus()
    return
  }

  try {
    loading.value = true
    error.value = null

    let fechaFinalizacion = formData.value.fecha_finalizacion
    if (fechaFinalizacion && fechaFinalizacion.length === 10) {
      fechaFinalizacion = `${fechaFinalizacion}T23:59:00`
    }

    const payload = {
      titulo: formData.value.titulo,
      descripcion: formData.value.descripcion,
      fecha_finalizacion: fechaFinalizacion,
      opciones: opciones.value.map(o => ({ texto_opcion: o.texto_opcion, color: o.color }))
    }

    const result = await encuestasService.crearEncuesta(payload)
    router.push(`/encuestas/${result.data.id_encuesta}`)
  } catch (err) {
    error.value = err.response?.data?.error || 'No pudimos crear la encuesta. Probá de nuevo en un rato.'
    console.error('Error creando encuesta:', err)
    await nextTick()
    document.getElementById('error-general')?.focus()
  } finally {
    loading.value = false
  }
}

const handleCancelar = () => {
  router.push('/encuestas')
}
</script>

<template>
  <div class="crear">
    <div class="container crear-wrap">
      <header class="crear-head">
        <h1>Crear encuesta</h1>
        <p>Armá la pregunta, sumá las opciones y elegí hasta cuándo se puede votar.</p>
      </header>

      <form class="crear-form card" novalidate @submit.prevent="handleSubmit">
        <div
          v-if="error"
          id="error-general"
          class="alert alert-danger"
          role="alert"
          tabindex="-1"
        >
          {{ error }}
        </div>

        <div class="mb-4">
          <label for="titulo" class="form-label">Título</label>
          <input
            id="titulo"
            v-model="formData.titulo"
            type="text"
            class="form-control"
            :class="{ 'is-invalid': errors.titulo }"
            :aria-invalid="errors.titulo ? 'true' : null"
            :aria-describedby="errors.titulo ? 'titulo-error' : null"
            placeholder="Ej: ¿Cuál es el mejor equipo de fútbol?"
            maxlength="200"
            required
          >
          <div v-if="errors.titulo" id="titulo-error" class="invalid-feedback d-block">{{ errors.titulo }}</div>
        </div>

        <div class="mb-4">
          <label for="descripcion" class="form-label">Descripción</label>
          <textarea
            id="descripcion"
            v-model="formData.descripcion"
            class="form-control"
            :class="{ 'is-invalid': errors.descripcion }"
            :aria-invalid="errors.descripcion ? 'true' : null"
            :aria-describedby="errors.descripcion ? 'descripcion-error' : null"
            rows="4"
            placeholder="Contá de qué se trata la encuesta"
            maxlength="1000"
            required
          ></textarea>
          <div v-if="errors.descripcion" id="descripcion-error" class="invalid-feedback d-block">{{ errors.descripcion }}</div>
        </div>

        <div class="mb-4">
          <label for="fecha_finalizacion" class="form-label">Fecha de cierre</label>
          <input
            id="fecha_finalizacion"
            v-model="formData.fecha_finalizacion"
            type="date"
            class="form-control fecha"
            :class="{ 'is-invalid': errors.fecha_finalizacion }"
            :aria-invalid="errors.fecha_finalizacion ? 'true' : null"
            :aria-describedby="errors.fecha_finalizacion ? 'fecha-error' : 'fecha-ayuda'"
            :min="minDate"
            required
          >
          <div id="fecha-ayuda" class="form-text">La encuesta cierra a las 23:59 de ese día.</div>
          <div v-if="errors.fecha_finalizacion" id="fecha-error" class="invalid-feedback d-block">{{ errors.fecha_finalizacion }}</div>
        </div>

        <fieldset class="mb-4 opciones">
          <legend class="form-label">Opciones</legend>
          <p class="form-text mb-3">Entre {{ MIN_OPCIONES }} y {{ MAX_OPCIONES }} opciones. El color identifica cada opción en los resultados.</p>

          <ul class="opciones-lista">
            <li v-for="(opcion, index) in opciones" :key="opcion.uid" class="opcion-item">
              <div class="opcion-campos">
                <div class="opcion-texto">
                  <label :for="`opcion_${opcion.uid}`" class="visually-hidden">Texto de la opción {{ index + 1 }}</label>
                  <input
                    :id="`opcion_${opcion.uid}`"
                    v-model="opcion.texto_opcion"
                    type="text"
                    class="form-control"
                    :class="{ 'is-invalid': errors[`opcion_${opcion.uid}`] }"
                    :aria-invalid="errors[`opcion_${opcion.uid}`] ? 'true' : null"
                    :aria-describedby="errors[`opcion_${opcion.uid}`] ? `opcion_${opcion.uid}-error` : null"
                    :placeholder="`Opción ${index + 1}`"
                    maxlength="200"
                  >
                </div>
                <div class="opcion-color">
                  <label :for="`color_${opcion.uid}`" class="visually-hidden">Color de la opción {{ index + 1 }}</label>
                  <input
                    v-model="opcion.color"
                    type="color"
                    class="form-control form-control-color"
                    :class="{ 'is-invalid': errors[`color_${opcion.uid}`] }"
                    :aria-label="`Elegir color de la opción ${index + 1}`"
                  >
                  <input
                    :id="`color_${opcion.uid}`"
                    v-model="opcion.color"
                    type="text"
                    class="form-control"
                    :class="{ 'is-invalid': errors[`color_${opcion.uid}`] }"
                    :aria-invalid="errors[`color_${opcion.uid}`] ? 'true' : null"
                    :aria-describedby="errors[`color_${opcion.uid}`] ? `color_${opcion.uid}-error` : null"
                    placeholder="#1F4FA3"
                    maxlength="7"
                    spellcheck="false"
                    autocomplete="off"
                  >
                </div>
                <button
                  v-if="opciones.length > MIN_OPCIONES"
                  type="button"
                  class="btn btn-outline-secondary btn-quitar"
                  :aria-label="`Quitar opción ${index + 1}`"
                  @click="eliminarOpcion(index)"
                >
                  <Trash2 :size="18" aria-hidden="true" />
                </button>
              </div>
              <div v-if="errors[`opcion_${opcion.uid}`]" :id="`opcion_${opcion.uid}-error`" class="invalid-feedback d-block">{{ errors[`opcion_${opcion.uid}`] }}</div>
              <div v-if="errors[`color_${opcion.uid}`]" :id="`color_${opcion.uid}-error`" class="invalid-feedback d-block">{{ errors[`color_${opcion.uid}`] }}</div>
            </li>
          </ul>

          <button
            type="button"
            class="btn btn-outline-primary"
            :disabled="!puedeAgregar"
            @click="agregarOpcion"
          >
            <Plus :size="18" aria-hidden="true" />
            Agregar opción
          </button>
          <p v-if="!puedeAgregar" class="form-text mt-2 mb-0">Llegaste al máximo de {{ MAX_OPCIONES }} opciones.</p>
          <span class="visually-hidden" role="status" aria-live="polite">{{ aviso }}</span>
        </fieldset>

        <div class="crear-acciones">
          <button type="button" class="btn btn-outline-secondary" :disabled="loading" @click="handleCancelar">
            Cancelar
          </button>
          <button type="submit" class="btn btn-primary" :disabled="loading" :aria-busy="loading">
            <Loader2 v-if="loading" :size="18" class="girar" aria-hidden="true" />
            {{ loading ? 'Creando…' : 'Crear encuesta' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.crear { padding: 2rem 0 4rem; }
.crear-wrap { max-width: 760px; }
.crear-head { margin-bottom: 1.5rem; }
.crear-head h1 { margin-bottom: 0.5rem; }
.crear-head p { color: var(--c-ink-2); margin: 0; }
.crear-form { padding: 1.5rem; }
.fecha { max-width: 220px; }
.opciones { border: 0; padding: 0; min-width: 0; }
.opciones legend { float: none; font-size: 1rem; width: auto; margin-bottom: 0.25rem; }
.opciones-lista { list-style: none; padding: 0; margin: 0 0 1rem; display: grid; gap: 0.75rem; }
.opcion-item { background: var(--c-bg); border: 1px solid var(--c-border); border-radius: var(--radius-sm); padding: 0.75rem; }
.opcion-campos { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: flex-start; }
.opcion-texto { flex: 1 1 220px; min-width: 0; }
.opcion-color { display: flex; gap: 0.5rem; flex: 0 1 200px; }
.opcion-color .form-control-color { flex: 0 0 52px; width: 52px; min-height: 44px; padding: 0.25rem; }
.opcion-color input[type="text"] { min-width: 0; flex: 1; }
.btn-quitar { flex: 0 0 44px; padding: 0; }
.crear-acciones { display: flex; justify-content: flex-end; gap: 0.75rem; flex-wrap: wrap; }
.girar { animation: girar 1s linear infinite; }
@keyframes girar { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .girar { animation: none; } }
@media (max-width: 575px) {
  .crear-form { padding: 1rem; }
  .crear-acciones { flex-direction: column-reverse; }
  .crear-acciones .btn { width: 100%; }
  .opcion-color { flex: 1 1 100%; }
}
</style>
