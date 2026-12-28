<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { Plus, Trash2, Loader2, LogIn } from 'lucide-vue-next'
import encuestasService from '@/services/encuestasService'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import RecortePortadaModal from '@/components/RecortePortadaModal.vue'
import PortadaEncuesta from '@/components/ui/PortadaEncuesta.vue'
import BarraProgreso from '@/components/ui/BarraProgreso.vue'
import { isAuthenticated, getSSOLoginUrl } from '../session/sso'
import { mensajeError, codigoError } from '@/utils/errores'
import { nextColor, isValidHexColor } from '@/utils/helpers'
import { TIPOS_PORTADA, errorArchivoPortada, reducirImagen } from '@/utils/portadas'

const MIN_OPCIONES = 2
const MAX_DIAS_ANONIMA = 90
const KEY_BORRADOR = 'encuestas_top_borrador'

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

const logueado = ref(isAuthenticated())
const modo = ref('google') // 'google' solo vale con sesión
const modoEfectivo = computed(() => (modo.value === 'google' && !logueado.value) ? 'anonima' : modo.value)
const esInvitacion = computed(() => modoEfectivo.value === 'invitacion')
const sinCuenta = computed(() => modoEfectivo.value === 'anonima' || (esInvitacion.value && !logueado.value))
const cantidadInvitaciones = ref(10)
const requiereGoogle = ref(false)
const privada = ref(false)
const comentarios = ref('no')
const unVotoPorIp = ref(true)
const opcionesAbiertas = ref(false)
const anonDeshabilitada = ref(false)
const sesionVencida = ref(false)

const actualizarSesion = () => { logueado.value = isAuthenticated() }

const loading = ref(false)
const error = ref(null)
const errors = ref({})
const aviso = ref('')

// Portada (solo con cuenta): se sube después de crear la encuesta
const portada = ref(null)
const vistaPortada = ref('')
const recortePortada = ref(null)
const { mostrar_modal } = useModal()
const encuadrarPortada = () => {
  mostrar_modal(RecortePortadaModal, 'Encuadrar portada', {
    src: portada.value,
    recorte: recortePortada.value,
    onConfirmar: (recorte) => { recortePortada.value = recorte }
  }, { size: 'lg' })
}
const progresoPortada = ref(null)
const quitarPortada = () => {
  if (vistaPortada.value) URL.revokeObjectURL(vistaPortada.value)
  vistaPortada.value = ''
  portada.value = null
  recortePortada.value = null
  delete errors.value.portada
  const input = document.getElementById('portada')
  if (input) input.value = ''
}
const elegirPortada = (evento) => {
  const archivo = evento.target.files?.[0]
  quitarPortada()
  if (!archivo) return
  const problema = errorArchivoPortada(archivo)
  if (problema) {
    errors.value.portada = problema
    return
  }
  portada.value = archivo
  vistaPortada.value = URL.createObjectURL(archivo)
  encuadrarPortada()
}
onBeforeUnmount(quitarPortada)

const agregarOpcion = async () => {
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
const aFecha = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const minDate = aFecha(hoy)
// 23:59 del día elegido (yyyy-mm-dd) en la hora local del usuario
const cierreLocal = (fecha) => new Date(`${fecha}T23:59:00`)
// La encuesta cierra a las 23:59: el último día elegible es el que deja ese cierre dentro de los 90 días
const limiteAnonima = new Date(hoy.getTime() + MAX_DIAS_ANONIMA * 86400000)
const ultimoDia = new Date(limiteAnonima.getTime() - 86400000)
const maxDateAnonima = aFecha(ultimoDia)
const maxDateTexto = ultimoDia.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })
const maxDate = computed(() => sinCuenta.value ? maxDateAnonima : null)

// Borrador en sessionStorage para no perder lo escrito al ir a Google o si vence la sesión
const guardarBorrador = (modoGuardado = modo.value) => {
  try {
    sessionStorage.setItem(KEY_BORRADOR, JSON.stringify({
      formData: formData.value,
      modo: modoGuardado,
      cantidad: cantidadInvitaciones.value,
      requiereGoogle: requiereGoogle.value,
      privada: privada.value,
      comentarios: comentarios.value,
      un_voto_por_ip: unVotoPorIp.value,
      opcionesAbiertas: opcionesAbiertas.value,
      opciones: opciones.value.map(o => ({ texto_opcion: o.texto_opcion, color: o.color }))
    }))
  } catch { /* almacenamiento no disponible: se sigue sin borrador */ }
}
const borrarBorrador = () => { try { sessionStorage.removeItem(KEY_BORRADOR) } catch { /* nada */ } }
const restaurarBorrador = () => {
  try {
    const raw = sessionStorage.getItem(KEY_BORRADOR)
    if (!raw) return
    sessionStorage.removeItem(KEY_BORRADOR)
    const b = JSON.parse(raw)
    const f = b?.formData || {}
    formData.value = {
      titulo: String(f.titulo || '').slice(0, 255),
      descripcion: String(f.descripcion || '').slice(0, 1000),
      fecha_finalizacion: /^\d{4}-\d{2}-\d{2}$/.test(f.fecha_finalizacion) ? f.fecha_finalizacion : ''
    }
    if (Array.isArray(b.opciones) && b.opciones.length >= MIN_OPCIONES) {
      const lista = []
      b.opciones.forEach(o => {
        lista.push({
          uid: ++seq,
          texto_opcion: String(o?.texto_opcion || '').slice(0, 255),
          color: isValidHexColor(o?.color) ? o.color : nextColor(lista.map(x => x.color))
        })
      })
      opciones.value = lista
    }
    if (['google', 'anonima', 'invitacion'].includes(b.modo)) modo.value = b.modo
    if (Number.isInteger(b.cantidad)) cantidadInvitaciones.value = b.cantidad
    requiereGoogle.value = b.requiereGoogle === true
    privada.value = b.privada === true
    unVotoPorIp.value = b.un_voto_por_ip !== false
    opcionesAbiertas.value = b.opcionesAbiertas === true
    if (['publicos', 'registrados'].includes(b.comentarios)) comentarios.value = b.comentarios
    recuperado.value = true
  } catch { /* borrador ilegible: se descarta */ }
}
const recuperado = ref(false)

const ingresarConGoogle = () => {
  // Se conserva el tipo que se ve elegido, salvo que se ingrese para recuperar la encuesta con Google
  guardarBorrador(anonDeshabilitada.value || sesionVencida.value ? modo.value : modoEfectivo.value)
  localStorage.setItem('encuestas_top_return_url', '/encuestas/nueva')
  window.location.href = getSSOLoginUrl()
}

// El "Ingresar" de la barra superior también sale de la página: se guarda lo escrito
const guardarAntesDeIngresar = () => {
  const hayTexto = formData.value.titulo || formData.value.descripcion || formData.value.fecha_finalizacion ||
    opciones.value.some(o => o.texto_opcion)
  if (hayTexto) guardarBorrador(modoEfectivo.value)
}

onMounted(() => {
  window.addEventListener('app_encuestas_antes_login', guardarAntesDeIngresar)
  window.addEventListener('app_encuestas_login', actualizarSesion)
  window.addEventListener('app_encuestas_logout', actualizarSesion)
  window.addEventListener('storage', actualizarSesion)
  restaurarBorrador()
})
onBeforeUnmount(() => {
  window.removeEventListener('app_encuestas_antes_login', guardarAntesDeIngresar)
  window.removeEventListener('app_encuestas_login', actualizarSesion)
  window.removeEventListener('app_encuestas_logout', actualizarSesion)
  window.removeEventListener('storage', actualizarSesion)
})

const validarFormulario = () => {
  const e = {}
  const orden = []
  const falla = (id, msg) => { e[id] = msg; orden.push(id) }

  const largoTitulo = formData.value.titulo.trim().length
  if (!largoTitulo) falla('titulo', 'Escribí un título para la encuesta.')
  else if (largoTitulo < 3) falla('titulo', 'El título tiene que tener al menos 3 caracteres.')

  if (!formData.value.fecha_finalizacion) {
    falla('fecha_finalizacion', 'Elegí la fecha de cierre.')
  } else {
    const f = formData.value.fecha_finalizacion
    const fechaCierre = cierreLocal(f)
    if (isNaN(fechaCierre) || fechaCierre <= new Date()) {
      falla('fecha_finalizacion', 'La fecha de cierre tiene que ser futura.')
    } else if (sinCuenta.value && fechaCierre > new Date(Date.now() + MAX_DIAS_ANONIMA * 86400000)) {
      falla('fecha_finalizacion', `Sin cuenta, la encuesta puede durar hasta ${MAX_DIAS_ANONIMA} días. Elegí una fecha hasta el ${maxDateTexto}.`)
    }
  }

  const n = cantidadInvitaciones.value
  if (esInvitacion.value && !(Number.isInteger(n) && n >= 2 && n <= 500)) {
    falla('cantidad_invitaciones', 'Indicá entre 2 y 500 invitaciones.')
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
  actualizarSesion()
  anonDeshabilitada.value = false
  sesionVencida.value = false

  const orden = validarFormulario()
  if (orden.length) {
    await nextTick()
    document.getElementById(orden[0])?.focus()
    return
  }

  try {
    loading.value = true
    error.value = null

    const payload = {
      titulo: formData.value.titulo.trim(),
      descripcion: formData.value.descripcion,
      // Con zona (UTC), para que el servidor no la interprete en la suya
      fecha_finalizacion: cierreLocal(formData.value.fecha_finalizacion).toISOString(),
      modo: modoEfectivo.value,
      privada: privada.value,
      comentarios: comentarios.value,
      un_voto_por_ip: unVotoPorIp.value,
      opciones_abiertas: opcionesAbiertas.value,
      ...(esInvitacion.value ? { cantidad_invitaciones: cantidadInvitaciones.value, requiere_google: requiereGoogle.value } : {}),
      opciones: opciones.value.map(o => ({ texto_opcion: o.texto_opcion, color: o.color }))
    }

    const result = await encuestasService.crearEncuesta(payload, { anonimo: sinCuenta.value })
    borrarBorrador()
    const id = result.data.id_encuesta
    // La encuesta ya existe: si la imagen falla, se reintenta desde el detalle
    let errorPortada = ''
    if (portada.value && logueado.value) {
      try {
        progresoPortada.value = 0
        const recorte = recortePortada.value
        const subida = await encuestasService.subirPortada(id, await reducirImagen(portada.value), (p) => { progresoPortada.value = p })
        if (recorte) await encuestasService.guardarRecorte(id, subida.portada, recorte)
      } catch (err) {
        console.error('Error subiendo la portada:', err)
        errorPortada = `La encuesta se creó, pero no pudimos subir la portada. ${mensajeError(err, 'Probá agregarla de nuevo.')}`
      }
    }
    if (errorPortada) router.push({ path: `/encuestas/${id}`, state: { errorPortada } })
    else router.push(`/encuestas/${id}${esInvitacion.value ? '/invitaciones' : ''}`)
  } catch (err) {
    const codigo = codigoError(err)
    anonDeshabilitada.value = codigo === 'ANON_DISABLED'
    sesionVencida.value = err?.response?.status === 401
    if (sesionVencida.value) {
      guardarBorrador()
      error.value = 'Tu sesión de Google venció. Lo que escribiste queda guardado: podés ingresar de nuevo o crear la encuesta sin cuenta.'
    } else {
      error.value = mensajeError(err, 'No pudimos crear la encuesta. Probá de nuevo en un rato.')
    }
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
          <p class="mb-0">{{ error }}</p>
          <button v-if="anonDeshabilitada || sesionVencida" type="button" class="btn btn-outline-primary btn-sm mt-2" @click="ingresarConGoogle">
            <LogIn :size="16" aria-hidden="true" /> {{ anonDeshabilitada ? 'Ingresar con Google para crearla' : 'Ingresar con Google' }}
          </button>
        </div>

        <div v-if="recuperado" class="alert alert-info" role="status">Recuperamos lo que habías escrito.</div>

        <fieldset class="mb-4 modo">
          <legend class="form-label">Tipo de encuesta</legend>
          <label v-if="logueado" class="modo-opcion" :class="{ 'is-selected': modo === 'google' }">
            <input v-model="modo" type="radio" name="modo" value="google" class="modo-radio">
            <span><strong>Con Google</strong><span class="modo-texto">Para votar hace falta ingresar con una cuenta de Google.</span></span>
          </label>
          <label class="modo-opcion" :class="{ 'is-selected': modoEfectivo === 'anonima' }">
            <input :checked="modoEfectivo === 'anonima'" type="radio" name="modo" value="anonima" class="modo-radio" @change="modo = 'anonima'">
            <span><strong>Sin cuenta</strong><span class="modo-texto">Cualquiera puede votar sin ingresar. Los resultados son orientativos y la encuesta dura hasta {{ MAX_DIAS_ANONIMA }} días. {{ logueado ? 'Queda asociada a tu cuenta: para administrarla tenés que ingresar con ella.' : 'Vas a poder administrarla solo desde este navegador.' }}</span></span>
          </label>
          <label class="modo-opcion" :class="{ 'is-selected': modo === 'invitacion' }">
            <input v-model="modo" type="radio" name="modo" value="invitacion" class="modo-radio">
            <span><strong>Por invitación</strong><span class="modo-texto">Cantidad limitada de votos: cada enlace permite votar una sola vez.</span></span>
          </label>
        </fieldset>

        <div v-if="esInvitacion" class="mb-4">
          <label for="cantidad_invitaciones" class="form-label">Cantidad de invitaciones (votos)</label>
          <input id="cantidad_invitaciones" v-model.number="cantidadInvitaciones" type="number" min="2" max="500" step="1"
            class="form-control fecha" :class="{ 'is-invalid': errors.cantidad_invitaciones }">
          <div v-if="errors.cantidad_invitaciones" class="invalid-feedback d-block">{{ errors.cantidad_invitaciones }}</div>
          <div class="form-check mt-3">
            <input id="requiere_google" v-model="requiereGoogle" type="checkbox" class="form-check-input">
            <label for="requiere_google" class="form-check-label">Pedir además ingreso con Google (un voto por cuenta)</label>
          </div>
        </div>
        <div class="form-check mb-4">
          <input id="privada" v-model="privada" type="checkbox" class="form-check-input" aria-describedby="privada-ayuda">
          <label for="privada" class="form-check-label"><strong>Encuesta privada</strong></label>
          <div id="privada-ayuda" class="form-text">No aparece en el listado público y los resultados solo los ven quienes votaron y vos. Cualquiera que tenga el enlace puede ver la pregunta{{ esInvitacion ? '' : ' y votar' }}. El equipo de Greenborn puede revisarla para <router-link to="/privacidad-encuestas" target="_blank">moderar el uso indebido</router-link>.</div>
        </div>
        <div v-if="modoEfectivo === 'anonima'" class="form-check mb-4">
          <input id="un_voto_por_ip" v-model="unVotoPorIp" type="checkbox" class="form-check-input" aria-describedby="un-voto-ip-ayuda">
          <label for="un_voto_por_ip" class="form-check-label"><strong>Un solo voto por dirección IP</strong></label>
          <div id="un-voto-ip-ayuda" class="form-text">Frena votos repetidos. Desactivalo si van a votar varias personas desde la misma red (casa, escuela, oficina o datos móviles).</div>
        </div>
        <div class="mb-4">
          <label for="comentarios" class="form-label"><strong>Comentarios</strong></label>
          <select id="comentarios" v-model="comentarios" class="form-select" aria-describedby="comentarios-ayuda">
            <option value="no">Sin comentarios</option>
            <option value="publicos">Públicos: cualquiera puede leerlos</option>
            <option value="registrados">Ocultos: solo quienes ingresan</option>
          </select>
          <div id="comentarios-ayuda" class="form-text">Para comentar hay que ingresar con Google y cada comentario muestra el nombre de su autor. Ver el <a href="/reglamento.html" target="_blank" rel="noopener">reglamento</a>.</div>
        </div>
        <div v-if="!logueado" class="alert alert-info mb-4" role="note">
          <p class="mb-2">No necesitás cuenta. Vas a poder administrarla solo desde este navegador. Los resultados de las encuestas sin cuenta son orientativos y duran hasta {{ MAX_DIAS_ANONIMA }} días.</p>
          <button type="button" class="btn btn-outline-primary btn-sm" @click="ingresarConGoogle">
            <LogIn :size="16" aria-hidden="true" /> Ingresar con Google
          </button>
          <span class="form-text ms-2">Conservamos lo que escribiste.</span>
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
            maxlength="255"
            required
          >
          <div v-if="errors.titulo" id="titulo-error" class="invalid-feedback d-block">{{ errors.titulo }}</div>
        </div>

        <div class="mb-4">
          <label for="descripcion" class="form-label">Descripción (opcional)</label>
          <textarea
            id="descripcion"
            v-model="formData.descripcion"
            class="form-control"
            rows="4"
            placeholder="Contá de qué se trata la encuesta"
            maxlength="1000"
          ></textarea>
        </div>

        <div v-if="logueado" class="mb-4">
          <label for="portada" class="form-label">Imagen de portada (opcional)</label>
          <input
            id="portada"
            type="file"
            :accept="TIPOS_PORTADA"
            class="form-control"
            :class="{ 'is-invalid': errors.portada }"
            aria-describedby="portada-ayuda"
            @change="elegirPortada"
          >
          <div id="portada-ayuda" class="form-text">Se muestra en la encuesta y al compartirla en redes. Queda mejor apaisada. Es pública para quien tenga su enlace, aunque la encuesta sea privada. Al subirla declarás que tenés permiso para usarla: <router-link :to="{ path: '/privacidad-encuestas', hash: '#p-imagenes' }" target="_blank">reglas sobre imágenes</router-link>.</div>
          <div v-if="errors.portada" class="invalid-feedback d-block">{{ errors.portada }}</div>
          <div v-if="vistaPortada" class="mt-2">
            <PortadaEncuesta :src="vistaPortada" :recorte="recortePortada" />
            <div class="d-flex flex-wrap gap-2 mt-2">
              <button type="button" class="btn btn-outline-secondary btn-sm" @click="encuadrarPortada">Ajustar encuadre</button>
              <button type="button" class="btn btn-outline-secondary btn-sm" @click="quitarPortada">Quitar imagen</button>
            </div>
          </div>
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
            :max="maxDate"
            required
          >
          <div id="fecha-ayuda" class="form-text">La encuesta cierra a las 23:59 de ese día.<template v-if="sinCuenta"> Sin cuenta, podés elegir hasta el {{ maxDateTexto }}.</template></div>
          <div v-if="errors.fecha_finalizacion" id="fecha-error" class="invalid-feedback d-block">{{ errors.fecha_finalizacion }}</div>
        </div>

        <fieldset class="mb-4 opciones">
          <legend class="form-label">Opciones</legend>
          <p class="form-text mb-3">Al menos {{ MIN_OPCIONES }} opciones. El color identifica cada opción en los resultados.</p>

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
                    maxlength="255"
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
            @click="agregarOpcion"
          >
            <Plus :size="18" aria-hidden="true" />
            Agregar opción
          </button>
          <span class="visually-hidden" role="status" aria-live="polite">{{ aviso }}</span>
          <div class="form-check mt-3">
            <input id="opciones_abiertas" v-model="opcionesAbiertas" type="checkbox" class="form-check-input" aria-describedby="opciones-abiertas-ayuda">
            <label for="opciones_abiertas" class="form-check-label">Permitir que usuarios registrados propongan opciones</label>
            <div id="opciones-abiertas-ayuda" class="form-text">Quien ingrese con Google podrá proponer una opción. No se publica hasta que la apruebes; te avisamos en la encuesta.</div>
          </div>
        </fieldset>

        <BarraProgreso v-if="progresoPortada !== null" :valor="progresoPortada" class="mb-3" />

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
.modo { border: 0; padding: 0; min-width: 0; display: grid; gap: 0.5rem; }
.modo legend { float: none; font-size: 1rem; width: auto; margin-bottom: 0.25rem; }
.modo-opcion { display: flex; gap: 0.75rem; align-items: flex-start; min-height: 44px; padding: 0.75rem; border: 1px solid var(--c-border); border-radius: var(--radius); background: var(--c-surface); cursor: pointer; }
.modo-opcion.is-selected { border-color: var(--c-primary); background: var(--c-accent-soft); }
.modo-opcion:has(.modo-radio:focus-visible) { outline: 2px solid var(--c-primary); outline-offset: 2px; }
.modo-radio { flex: none; width: 1.15rem; height: 1.15rem; margin: 0.2rem 0 0; accent-color: var(--c-primary); }
.modo-texto { display: block; color: var(--c-ink-2); font-size: 0.9375rem; }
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
@media (max-width: 575.98px) {
  .crear-form { padding: 1rem; }
  .crear-acciones { flex-direction: column-reverse; }
  .crear-acciones .btn { width: 100%; }
  .opcion-color { flex: 1 1 100%; }
}
</style>
