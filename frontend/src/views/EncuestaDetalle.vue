<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ArrowLeft, Share2, CalendarClock, CircleCheck, TriangleAlert, Trash2, Info, ImagePlus } from 'lucide-vue-next'
import encuestasService from '@/services/encuestasService'
import { isAuthenticated, getSSOLoginUrl } from '../session/sso'
import { esModoInvitacion, isExpired, formatDateShort, textoCierre, esModoGoogle, TEXTO_ANON_RESULTADOS } from '@/utils/helpers'
import { mensajeError } from '@/utils/errores'
import Comentarios from '@/components/Comentarios.vue'
import AportesOpciones from '@/components/AportesOpciones.vue'
import DenunciaModal from '@/components/DenunciaModal.vue'
import { TIPOS_PORTADA, errorArchivoPortada, reducirImagen, urlPortada } from '@/utils/portadas'
import RecortePortadaModal from '@/components/RecortePortadaModal.vue'
import BarraProgreso from '@/components/ui/BarraProgreso.vue'
import PortadaEncuesta from '@/components/ui/PortadaEncuesta.vue'
import GraficoResultados from '@/components/GraficoResultados.vue'
import CompartirModal from '@/components/CompartirModal.vue'
import VotarModal from '@/components/VotarModal.vue'
import ConfirmarVotoModal from '@/components/ConfirmarVotoModal.vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import ModoBadge from '@/components/ui/ModoBadge.vue'
import LoadingState from '@/components/ui/LoadingState.vue'
import EmptyState from '@/components/ui/EmptyState.vue'

const KEY_PENDIENTE = 'encuestas_top_voto_pendiente'
const KEY_RETURN = 'encuestas_top_return_id'

// Rechazos definitivos del backend: reintentar no sirve
const ERRORES_DEFINITIVOS = {
  ALREADY_VOTED_IP: 'Ya se votó en esta encuesta desde tu conexión y admite un solo voto por dirección IP.',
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
const { mostrar_modal, ocultar_modal, mostrar_confirm, mostrar_alerta } = useModal()
const opcionPendiente = ref(null)
const votoPendienteProcesado = ref(false)
const gracias = ref(false)
const errorVotoPendiente = ref(null) // { mensaje, reintentable }
const enviandoPendiente = ref(false)
let cargaSeq = 0

const cerrada = computed(() => !!encuesta.value && isExpired(encuesta.value.fecha_finalizacion))
const logueado = computed(() => isAuthenticated())
const esGoogle = computed(() => !encuesta.value || esModoGoogle(encuesta.value.modo))
const porInvitacion = computed(() => esModoInvitacion(encuesta.value?.modo))
const invitacion = computed(() => String(route.query.invitacion || ''))
const faltaGoogle = computed(() => porInvitacion.value && !!encuesta.value?.requiere_google && !!invitacion.value && !logueado.value && !cerrada.value)
const ingresarParaVotar = () => {
  // Se vuelve al mismo enlace, con su código, después del login
  localStorage.setItem('encuestas_top_return_url', route.fullPath)
  window.location.href = getSSOLoginUrl()
}
// Con Google se conserva el comportamiento de siempre; sin cuenta manda lo que calcula el servidor
const puedeVotar = computed(() => {
  if (!encuesta.value || cerrada.value) return false
  if (!esGoogle.value) return !encuesta.value.ya_voto && !!encuesta.value.puede_votar
  return !logueado.value || !encuesta.value.ya_voto
})
const yaVoto = computed(() => !!encuesta.value && !!encuesta.value.ya_voto && (!esGoogle.value || logueado.value))
const votoNoDisponible = computed(() => !!encuesta.value && !esGoogle.value && !cerrada.value && !encuesta.value.ya_voto && !encuesta.value.puede_votar)

const borrando = ref(false)

const cambiarVotoPorIp = async (evento) => {
  try {
    await encuestasService.configurarVotoPorIp(encuesta.value.id_encuesta, evento.target.checked, { anonimo: !esGoogle.value })
  } catch (err) {
    mostrar_alerta(mensajeError(err), { tipo: 'error', texto_plano: true })
  }
  await cargarDatos({ silencioso: true })
}

const borrarEncuesta = async () => {
  if (borrando.value) return
  borrando.value = true
  try {
    await encuestasService.eliminarEncuesta(encuesta.value.id_encuesta, { anonimo: !esGoogle.value })
    router.push('/encuestas')
  } catch (err) {
    console.error('Error al eliminar la encuesta:', err)
    mostrar_alerta(mensajeError(err, 'No pudimos eliminar la encuesta. Probá de nuevo en unos instantes.'), { tipo: 'error', texto_plano: true })
  } finally {
    borrando.value = false
  }
}
const abrirBorrado = () => {
  mostrar_confirm({
    title: 'Eliminar encuesta',
    text: `Vas a eliminar "${encuesta.value?.titulo}" junto con sus votos. No se puede deshacer.`,
    texto_plano: true,
    severity_confirmar: 'danger',
    confirmar_accion: borrarEncuesta
  })
}
// Vista elegida (barras o torta): el modal de compartir descarga la misma
const vistaGrafico = ref('barras')
const inputPortada = ref(null)
const guardandoPortada = ref(false)
const progresoPortada = ref(null)
// Si la subida falló al crear la encuesta, se avisa acá para reintentar
const errorPortada = ref(history.state?.errorPortada || '')

const cambiarPortada = async (accion) => {
  guardandoPortada.value = true
  errorPortada.value = ''
  try {
    await accion(encuesta.value.id_encuesta)
    await cargarDatos({ silencioso: true })
  } catch (err) {
    console.error('Error con la portada:', err)
    errorPortada.value = mensajeError(err, 'No pudimos guardar la portada. Probá de nuevo en unos instantes.')
  } finally {
    guardandoPortada.value = false
    progresoPortada.value = null
  }
}
const elegirPortada = async (evento) => {
  const archivo = evento.target.files?.[0]
  evento.target.value = ''
  if (!archivo) return
  errorPortada.value = errorArchivoPortada(archivo)
  if (errorPortada.value) return
  abrirRecorte(archivo, null, (recorte) => cambiarPortada(async (id) => {
    progresoPortada.value = 0
    const { portada } = await encuestasService.subirPortada(id, await reducirImagen(archivo), (p) => { progresoPortada.value = p })
    await encuestasService.guardarRecorte(id, portada, recorte)
  }))
}
const abrirRecorte = (src, recorte, onConfirmar) => {
  mostrar_modal(RecortePortadaModal, 'Encuadrar portada', { src, recorte, onConfirmar }, { size: 'lg' })
}
const ajustarEncuadre = () => {
  const { portada, portada_recorte } = encuesta.value
  abrirRecorte(urlPortada(portada, 'full'), portada_recorte,
    (recorte) => cambiarPortada((id) => encuestasService.guardarRecorte(id, portada, recorte)))
}
const quitarPortada = () => {
  mostrar_confirm({
    title: 'Quitar portada',
    text: 'La imagen se borra de la encuesta. Para volver a mostrarla vas a tener que subirla de nuevo.',
    texto_plano: true,
    severity_confirmar: 'danger',
    confirmar_accion: () => cambiarPortada((id) => encuestasService.eliminarPortada(id))
  })
}

const ocultos = computed(() => !!encuesta.value?.resultados_ocultos)
const hayOpciones = computed(() => !!encuesta.value && Array.isArray(encuesta.value.opciones) && encuesta.value.opciones.length > 0)

const cargarDatos = async ({ silencioso = false } = {}) => {
  const seq = ++cargaSeq
  const id = route.params.id
  if (!silencioso) loading.value = true
  error.value = null
  try {
    const res = await encuestasService.getEncuesta(id, { invitacion: invitacion.value })
    if (seq !== cargaSeq) return
    encuesta.value = res.data
  } catch (err) {
    if (seq !== cargaSeq) return
    console.error('Error cargando encuesta:', err)
    if (!silencioso) encuesta.value = null
    if (err?.response?.status === 410) {
      encuesta.value = null
      error.value = 'Esta encuesta fue retirada por moderación.'
      return
    }
    error.value = err?.response?.status === 404
      ? 'No encontramos esta encuesta. Puede que se haya eliminado o que el enlace esté incompleto.'
      : 'No pudimos cargar la encuesta. Revisá tu conexión e intentá de nuevo.'
  } finally {
    if (seq === cargaSeq) loading.value = false
  }
}

const limpiarPendiente = () => {
  try {
    localStorage.removeItem(KEY_PENDIENTE)
    localStorage.removeItem(KEY_RETURN)
  } catch { /* localStorage bloqueado: nada que limpiar */ }
}

const resetEstado = () => {
  encuesta.value = null
  opcionPendiente.value = null
  votoPendienteProcesado.value = false
  ocultar_modal()
  gracias.value = false
  errorVotoPendiente.value = null
  errorPortada.value = ''
}

const denunciar = () => mostrar_modal(DenunciaModal, 'Denunciar esta encuesta', { idEncuesta: encuesta.value.id_encuesta })

const handleVotar = () => {
  mostrar_modal(VotarModal, 'Votar', {
    encuesta: encuesta.value,
    invitacion: invitacion.value,
    onVotoExitoso: handleVotoExitoso,
    onRefrescar: () => cargarDatos({ silencioso: true })
  })
}

const handleVotoExitoso = () => {
  gracias.value = true
  cargarDatos({ silencioso: true })
}

const handleCompartir = () => {
  const enc = encuesta.value
  const grafico = (hayOpciones.value && !ocultos.value)
    ? {
        resultados: enc.resultado_preliminar || {},
        opciones: enc.opciones,
        titulo: enc.titulo,
        portada: enc.portada,
        recorte: enc.portada_recorte,
        vista: vistaGrafico.value
      }
    : null
  mostrar_modal(CompartirModal, 'Compartir encuesta', { encuesta: enc, grafico })
}

// Confirmación del voto guardado antes del login
const abrirConfirmarPendiente = () => {
  if (!opcionPendiente.value) return
  mostrar_modal(ConfirmarVotoModal, 'Confirmá tu voto', {
    opcion: opcionPendiente.value,
    onConfirm: confirmarVotoPendiente,
    onCancel: cancelarVotoPendiente
  }, { size: 'sm' })
}

onMounted(cargarDatos)

onBeforeUnmount(() => { cargaSeq++ })

watch(() => route.query.invitacion, () => { if (route.params.id) { resetEstado(); cargarDatos() } })

// Al cambiar de /encuestas/1 a /encuestas/2 el componente se reutiliza
watch(() => route.params.id, (nuevo, viejo) => {
  if (nuevo === viejo || nuevo === undefined) return
  resetEstado()
  cargarDatos()
})

// Mostrar la confirmación del voto pendiente tras iniciar sesión
const evaluarVotoPendiente = (enc) => {
  let votoPendiente = null
  let returnId = null
  try {
    votoPendiente = localStorage.getItem(KEY_PENDIENTE)
    returnId = localStorage.getItem(KEY_RETURN)
  } catch { /* localStorage bloqueado: no hay voto pendiente */ }
  if (
    !isAuthenticated() || !esModoGoogle(enc?.modo) || !votoPendiente || !returnId ||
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
    abrirConfirmarPendiente()
  } catch {
    limpiarPendiente()
  }
}

watch(() => encuesta.value, evaluarVotoPendiente, { immediate: true })

const confirmarVotoPendiente = async () => {
  if (enviandoPendiente.value) return
  const votoPendiente = localStorage.getItem(KEY_PENDIENTE)
  if (!votoPendiente) return
  enviandoPendiente.value = true
  errorVotoPendiente.value = null
  try {
    const { id_encuesta, id_opcion } = JSON.parse(votoPendiente)
    await encuestasService.votar(id_encuesta, { id_opcion })
    limpiarPendiente()
    gracias.value = true
    cargarDatos({ silencioso: true })
  } catch (err) {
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
  abrirConfirmarPendiente()
}

const descartarVotoPendiente = () => {
  limpiarPendiente()
  errorVotoPendiente.value = null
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
          <div class="detalle-acciones-der">
            <router-link v-if="porInvitacion && encuesta.es_propietario" :to="`/encuestas/${encuesta.id_encuesta}/invitaciones`" class="btn btn-primary">
              Ver invitaciones
            </router-link>
            <button v-if="encuesta.es_propietario" type="button" class="btn btn-outline-danger" @click="abrirBorrado">
              <Trash2 :size="18" aria-hidden="true" /> Eliminar encuesta
            </button>
            <button type="button" class="btn btn-outline-primary" @click="handleCompartir">
              <Share2 :size="18" aria-hidden="true" /> Compartir
            </button>
          </div>
        </div>

        <div v-if="errorPortada" class="alert alert-danger" role="alert">{{ errorPortada }}</div>

        <article class="detalle-card">
          <PortadaEncuesta :nombre="encuesta.portada" :recorte="encuesta.portada_recorte" variante="full" class="detalle-portada" />
          <header class="detalle-head">
            <div class="detalle-badges">
              <StatusBadge :expired="cerrada" />
              <ModoBadge :modo="encuesta.modo" />
              <span v-if="encuesta.privada" class="badge text-bg-secondary align-self-center">Privada</span>
            </div>
            <h1 class="detalle-titulo">{{ encuesta.titulo }}</h1>
            <p v-if="encuesta.descripcion" class="detalle-descripcion">{{ encuesta.descripcion }}</p>
            <p class="detalle-meta">
              <CalendarClock :size="18" aria-hidden="true" />
              <span>{{ textoCierre(encuesta.fecha_finalizacion) }}</span>
              <span v-if="encuesta.fecha_creacion" class="detalle-meta-sec">Creada el {{ formatDateShort(encuesta.fecha_creacion) }}</span>
            </p>
          </header>

          <div class="detalle-body">
            <div v-if="encuesta.puede_editar_portada" class="d-flex flex-wrap gap-2 mb-3">
              <input ref="inputPortada" type="file" :accept="TIPOS_PORTADA" class="d-none" @change="elegirPortada">
              <button type="button" class="btn btn-outline-secondary btn-sm" :disabled="guardandoPortada" @click="inputPortada.click()">
                <ImagePlus :size="16" aria-hidden="true" />
                {{ guardandoPortada ? 'Guardando…' : encuesta.portada ? 'Cambiar portada' : 'Agregar portada' }}
              </button>
              <button v-if="encuesta.portada" type="button" class="btn btn-outline-secondary btn-sm" :disabled="guardandoPortada" @click="ajustarEncuadre">
                Ajustar encuadre
              </button>
              <button v-if="encuesta.portada" type="button" class="btn btn-outline-danger btn-sm" :disabled="guardandoPortada" @click="quitarPortada">
                Quitar portada
              </button>
              <p class="form-text w-100 m-0">
                La imagen es pública para quien tenga su enlace, aunque la encuesta sea privada. Al subirla declarás que
                tenés permiso para usarla:
                <router-link :to="{ path: '/privacidad-encuestas', hash: '#p-imagenes' }">reglas sobre imágenes</router-link>.
              </p>
              <BarraProgreso v-if="progresoPortada !== null" :valor="progresoPortada" class="w-100" />
            </div>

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
              <span>{{ (!esGoogle || logueado) ? 'Elegí tu opción y dejá tu voto.' : 'Para votar necesitás ingresar. Te llevamos y volvés a esta encuesta.' }}</span>
              <button type="button" class="btn btn-primary" @click="handleVotar">Votar</button>
            </div>
            <p v-else-if="yaVoto && !gracias" class="alert alert-success mb-3" role="status">
              Ya votaste en esta encuesta. Gracias por participar.
            </p>
            <div v-else-if="faltaGoogle" class="alert alert-warning mb-3" role="status">
              <p class="mb-2">Esta invitación requiere ingresar con Google para votar.</p>
              <button type="button" class="btn btn-primary" @click="ingresarParaVotar">Ingresar con Google</button>
            </div>
            <p v-else-if="votoNoDisponible" class="alert alert-warning mb-3" role="status">
              {{ porInvitacion ? 'Para votar necesitás un enlace de invitación válido.' : 'Por ahora no se puede votar en esta encuesta.' }}{{ ocultos ? '' : ' Podés ver los resultados.' }}
            </p>
            <p v-else-if="cerrada" class="alert alert-warning mb-3" role="status">
              Esta encuesta ya cerró y no se puede votar.{{ ocultos ? '' : ' Podés ver los resultados finales.' }}
            </p>

            <div v-if="encuesta.es_propietario && encuesta.modo === 'anonima'" class="form-check form-switch mb-3">
              <input id="voto-ip" type="checkbox" class="form-check-input" :checked="!!encuesta.un_voto_por_ip" @change="cambiarVotoPorIp">
              <label for="voto-ip" class="form-check-label">Un solo voto por dirección IP</label>
            </div>

            <AportesOpciones :encuesta="encuesta" :invitacion="invitacion" :cerrada="cerrada"
              @cambio="cargarDatos({ silencioso: true })" />

            <h2 class="detalle-resultados">Resultados</h2>
            <p v-if="!esGoogle && !porInvitacion" class="detalle-orientativo"><Info :size="18" aria-hidden="true" />{{ TEXTO_ANON_RESULTADOS }}</p>

            <p v-if="ocultos" class="alert alert-secondary" role="status">
              Los resultados de esta encuesta son privados: solo los ven quienes votaron y quien la creó.<template v-if="esGoogle && !logueado"> Si ya votaste, ingresá con tu cuenta para verlos.</template>
            </p>
            <GraficoResultados v-else-if="hayOpciones" :resultados="encuesta.resultado_preliminar || {}"
              :opciones="encuesta.opciones" :titulo="encuesta.titulo" :portada="encuesta.portada" :recorte="encuesta.portada_recorte" v-model:vista="vistaGrafico" />
            <EmptyState v-else title="Esta encuesta todavía no tiene opciones"
              text="Cuando se carguen las opciones, vas a poder votar y ver los resultados acá." />
            <Comentarios :id-encuesta="encuesta.id_encuesta" :invitacion="invitacion" />
            <p class="detalle-denuncia">
              <button type="button" class="btn btn-link p-0" @click="denunciar">Denunciar esta encuesta</button>
              <span> · </span>
              <a href="/reglamento.html" target="_blank" rel="noopener">Reglamento</a>
              <template v-if="!esGoogle">
                <span> · </span>
                <router-link to="/privacidad-encuestas">{{ porInvitacion ? 'Privacidad en encuestas por invitación' : 'Privacidad en encuestas sin cuenta' }}</router-link>
              </template>
              <template v-if="encuesta.portada">
                <span> · </span>
                <router-link :to="{ path: '/privacidad-encuestas', hash: '#p-imagenes' }">Sobre las imágenes</router-link>
              </template>
            </p>
          </div>
        </article>
      </template>
    </div>
  </div>
</template>

<style scoped>
.detalle { padding: 1.5rem 0 4rem; }
.detalle-container { max-width: 820px; }
.detalle-acciones {
  display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; margin-bottom: 1rem;
}
.detalle-acciones-der { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.detalle-badges { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.detalle-orientativo { display: flex; align-items: center; gap: 0.4rem; color: var(--c-ink-2); margin: -0.5rem 0 1rem; }
.detalle-denuncia { margin: 1.5rem 0 0; color: var(--c-ink-2); font-size: 0.9375rem; }
.detalle-denuncia a { display: inline-flex; align-items: center; min-height: 44px; text-decoration: underline; text-underline-offset: 3px; }
.detalle-acciones .btn { display: inline-flex; align-items: center; gap: 0.4rem; }
.detalle-card {
  background: var(--c-surface);
  border: 1px solid var(--c-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
}
.detalle-portada { border-radius: 0; }
.detalle-head { padding: 1.5rem; border-bottom: 1px solid var(--c-border); background: var(--c-accent-soft); }
.detalle-titulo { font-size: clamp(1.5rem, 4vw, 2.25rem); font-weight: 700; margin: 0.75rem 0 0.5rem; overflow-wrap: anywhere; color: var(--c-ink); }
.detalle-descripcion { color: var(--c-ink); margin: 0 0 0.75rem; overflow-wrap: anywhere; white-space: pre-line; }
.detalle-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0; color: var(--c-ink-2); }
.detalle-body { padding: 1.5rem; }
.detalle-resultados { font-size: 1.375rem; font-weight: 700; margin: 1.5rem 0 1rem; }
.flex-none { flex: none; }
@media (max-width: 575.98px) {
  .detalle-acciones, .detalle-acciones-der { flex-direction: column; }
  .detalle-acciones .btn { justify-content: center; }
}
@media (min-width: 768px) {
  .detalle-head, .detalle-body { padding: 2rem; }
}
</style>
