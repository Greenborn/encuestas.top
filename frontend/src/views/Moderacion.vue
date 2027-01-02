<script setup>
import { ref, onMounted } from 'vue'
import apiClient from '@/config/axios'
import { CATEGORIAS_DENUNCIA } from '@/services/comentariosService'
import { mensajeError, codigoError } from '@/utils/errores'
import { getSSOLoginUrl } from '@/session/sso'

const SECCIONES = { denuncias: 'Denuncias', comentarios: 'Comentarios', encuestas: 'Encuestas retiradas', ips: 'IPs bloqueadas' }

const seccion = ref('denuncias')
const estado = ref('pendiente')
const pagina = ref(1)
const datos = ref({ filas: [], pages: 0, total: 0 })
const cargando = ref(false)
const error = ref('')
const prohibido = ref(false)
const integridad = ref(null)
// Motivo único para la próxima acción: queda en el registro y lo ve el autor
const motivo = ref('')
const idEncuesta = ref('')
const ipNueva = ref('')
let seq = 0

const cargar = async () => {
  const actual = ++seq
  cargando.value = true
  try {
    const { data } = await apiClient.get(`/moderacion/${seccion.value}`, { params: { page: pagina.value, estado: estado.value } })
    if (actual === seq) datos.value = data.data
  } catch (err) {
    if (codigoError(err) === 'ADMIN_REQUIRED') prohibido.value = true
    else error.value = mensajeError(err)
  } finally {
    if (actual === seq) cargando.value = false
  }
}

const ver = (s) => { seccion.value = s; pagina.value = 1; datos.value = { filas: [], pages: 0, total: 0 }; error.value = ''; cargar() }
const irPagina = (n) => { pagina.value = n; cargar() }

const actuar = async (ruta, cuerpo, metodo = 'put') => {
  error.value = ''
  if (!motivo.value.trim()) {
    error.value = 'Escribí el motivo antes de actuar.'
    document.getElementById('mod-motivo')?.focus()
    return
  }
  try {
    await apiClient.request({ method: metodo, url: `/moderacion/${ruta}`, data: { ...cuerpo, motivo: motivo.value } })
    ipNueva.value = ''
    motivo.value = ''
    await cargar()
  } catch (err) {
    error.value = mensajeError(err, err?.response?.data?.message)
  }
}

const verificar = async () => {
  try {
    integridad.value = (await apiClient.get('/moderacion/integridad')).data.data
  } catch (err) {
    error.value = mensajeError(err)
  }
}

const fecha = (v) => new Date(v).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })

// El ingreso normal no entrega el correo: solo lo necesitan los moderadores designados por correo
const compartirCorreo = () => {
  localStorage.setItem('encuestas_top_return_url', '/moderacion')
  window.location.href = getSSOLoginUrl({ conDatos: true })
}

onMounted(cargar)
</script>

<template>
  <div class="container mod">
    <h1>Moderación</h1>
    <div v-if="prohibido" class="alert alert-warning">
      <p>Tu cuenta no tiene permiso de moderación.</p>
      <p class="mb-2">Si te designaron por correo, ingresá compartiendo los datos de tu cuenta para que podamos reconocerte.</p>
      <button type="button" class="btn btn-outline-primary btn-sm" @click="compartirCorreo">Compartir mi correo</button>
    </div>
    <template v-else>
      <p>
        Antes de actuar, seguí los <a href="/reglamento.html#moderacion" target="_blank" rel="noopener">criterios de moderación</a>.
        <button type="button" class="btn btn-link p-0 align-baseline" @click="verificar">Verificar el registro legal</button>
      </p>
      <p v-if="integridad" :class="['alert', integridad.ok ? 'alert-success' : 'alert-danger']">
        {{ integridad.ok ? `Registro íntegro (${integridad.total} filas).` : `Registro alterado en la fila ${integridad.fallaEn}.` }}
      </p>

      <div class="d-flex flex-wrap gap-2 mb-3">
        <button v-for="(nombre, clave) in SECCIONES" :key="clave" type="button"
          :class="['btn', seccion === clave ? 'btn-primary' : 'btn-outline-primary']" @click="ver(clave)">{{ nombre }}</button>
        <select v-if="seccion === 'denuncias'" v-model="estado" class="form-select w-auto" aria-label="Estado" @change="irPagina(1)">
          <option value="pendiente">Pendientes</option>
          <option value="aceptada">Aceptadas</option>
          <option value="rechazada">Rechazadas</option>
        </select>
      </div>

      <label class="form-label" for="mod-motivo">Motivo de la acción (obligatorio; el autor de un comentario oculto lo ve)</label>
      <input id="mod-motivo" v-model="motivo" class="form-control mb-3" maxlength="500">

      <form v-if="seccion === 'encuestas'" class="d-flex gap-2 mb-3" @submit.prevent="actuar(`encuestas/${idEncuesta}`, { retirada: true })">
        <input v-model="idEncuesta" type="number" min="1" class="form-control w-auto" placeholder="Número de encuesta" aria-label="Número de encuesta" required>
        <button type="submit" class="btn btn-outline-danger">Retirar encuesta</button>
      </form>

      <form v-if="seccion === 'ips'" class="mb-3" @submit.prevent="actuar('ips', { ip: ipNueva }, 'post')">
        <div class="d-flex flex-wrap gap-2">
          <input v-model="ipNueva" class="form-control w-auto" placeholder="Dirección IP" aria-label="Dirección IP" maxlength="45" required>
          <button type="submit" class="btn btn-outline-danger">Bloquear IP</button>
        </div>
        <p class="form-text">No podrá publicar ni votar (sí leer, borrar lo propio y denunciar). Una IP puede ser compartida por muchas personas. En IPv6 se bloquea todo el grupo /64.</p>
      </form>

      <div v-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
      <p v-if="cargando">Cargando…</p>
      <p v-else-if="!datos.filas.length" class="text-body-secondary">No hay nada para mostrar.</p>

      <article v-for="f in datos.filas" :key="`${seccion}-${f.id ?? f.id_encuesta}`" class="mod-item">
        <template v-if="seccion === 'denuncias'">
          <p class="mb-1"><strong>#{{ f.id }} · {{ CATEGORIAS_DENUNCIA[f.categoria] || f.categoria }}</strong> · {{ fecha(f.fecha_creacion) }}</p>
          <p class="mb-1">
            Encuesta #{{ f.id_encuesta }}: {{ f.titulo ?? '(eliminada)' }}
            <span v-if="f.retirada" class="badge text-bg-danger">Retirada</span>
          </p>
          <p v-if="f.descripcion && f.tipo === 'encuesta'" class="mod-cita">{{ f.descripcion }}</p>
          <blockquote v-if="f.tipo === 'comentario'" class="mod-cita">
            {{ f.comentario_texto ?? '(eliminado)' }}
            <small v-if="f.autor_nombre">— {{ f.autor_apodo || f.autor_nombre }} ({{ f.autor_email || 'sin correo' }}), {{ f.comentario_estado }}</small>
          </blockquote>
          <p v-if="f.detalle" class="mb-1">Denuncia: {{ f.detalle }}</p>
          <p v-if="f.contacto" class="mb-1">Contacto: {{ f.contacto }}</p>
          <p v-if="f.resolucion" class="mb-1">Resolución: {{ f.resolucion }}</p>
          <div class="d-flex flex-wrap gap-2">
            <router-link v-if="f.titulo && !f.retirada" :to="`/encuestas/${f.codigo || f.id_encuesta}`" class="btn btn-outline-secondary btn-sm">Ver encuesta</router-link>
            <button v-if="f.tipo === 'comentario' && f.comentario_estado === 'visible'" type="button" class="btn btn-danger btn-sm"
              @click="actuar(`comentarios/${f.id_comentario}`, { visible: false })">Ocultar comentario</button>
            <button v-if="f.titulo && !f.retirada" type="button" class="btn btn-outline-danger btn-sm"
              @click="actuar(`encuestas/${f.id_encuesta}`, { retirada: true })">Retirar encuesta</button>
            <template v-if="f.estado === 'pendiente'">
              <button type="button" class="btn btn-outline-primary btn-sm" @click="actuar(`denuncias/${f.id}`, { estado: 'aceptada' })">Cerrar como aceptada</button>
              <button type="button" class="btn btn-outline-secondary btn-sm" @click="actuar(`denuncias/${f.id}`, { estado: 'rechazada' })">Rechazar</button>
            </template>
          </div>
        </template>

        <template v-else-if="seccion === 'comentarios'">
          <p class="mb-1">
            <strong>{{ f.autor_apodo || f.autor_nombre }}</strong> ({{ f.autor_email || 'sin correo' }}) · {{ fecha(f.fecha_creacion) }} · encuesta #{{ f.id_encuesta }} ·
            comentario #{{ f.id }}<span v-if="f.id_padre"> (respuesta a #{{ f.id_padre }})</span> ·
            {{ f.estado }}<span v-if="f.autor_suspendido" class="badge text-bg-danger ms-1">Autor suspendido</span>
          </p>
          <p class="mod-cita">{{ f.texto }}</p>
          <div class="d-flex flex-wrap gap-2">
            <button v-if="f.estado === 'visible'" type="button" class="btn btn-danger btn-sm" @click="actuar(`comentarios/${f.id}`, { visible: false })">Ocultar</button>
            <button v-if="f.estado === 'oculto'" type="button" class="btn btn-outline-primary btn-sm" @click="actuar(`comentarios/${f.id}`, { visible: true })">Restaurar</button>
            <button type="button" class="btn btn-outline-danger btn-sm" @click="actuar(`comentarios/${f.id}/autor`, { suspendido: !f.autor_suspendido })">
              {{ f.autor_suspendido ? 'Rehabilitar autor' : 'Suspender autor' }}
            </button>
          </div>
        </template>

        <template v-else-if="seccion === 'ips'">
          <p class="mb-1"><strong>{{ f.ip }}</strong> · {{ fecha(f.fecha) }}</p>
          <p class="mb-1">Motivo: {{ f.motivo }}</p>
          <button type="button" class="btn btn-outline-primary btn-sm" @click="actuar(`ips/${f.id}`, {}, 'delete')">Desbloquear</button>
        </template>

        <template v-else>
          <p class="mb-1"><strong>#{{ f.id_encuesta }} · {{ f.titulo }}</strong></p>
          <p class="mb-1">Motivo: {{ f.retirada_motivo }}</p>
          <button type="button" class="btn btn-outline-primary btn-sm" @click="actuar(`encuestas/${f.id_encuesta}`, { retirada: false })">Restaurar</button>
        </template>
      </article>

      <div v-if="datos.pages > 1" class="d-flex gap-2 align-items-center mt-3">
        <button type="button" class="btn btn-outline-secondary btn-sm" :disabled="pagina <= 1" @click="irPagina(pagina - 1)">Anterior</button>
        <span>{{ pagina }} de {{ datos.pages }}</span>
        <button type="button" class="btn btn-outline-secondary btn-sm" :disabled="pagina >= datos.pages" @click="irPagina(pagina + 1)">Siguiente</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.mod { padding: 2rem 0 3rem; max-width: 56rem; }
.mod-item { background: var(--c-surface); border: 1px solid var(--c-border); border-radius: var(--radius-lg); padding: 1rem; margin-bottom: 0.75rem; overflow-wrap: anywhere; }
.mod-cita { white-space: pre-line; border-left: 3px solid var(--c-border); padding-left: 0.75rem; }
</style>
