<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { Copy, Share2, Download, ArrowLeft } from 'lucide-vue-next'
import writeXlsxFile from 'write-excel-file/browser'
import encuestasService from '@/services/encuestasService'
import LoadingState from '@/components/ui/LoadingState.vue'
import { copyToClipboard, enlaceInvitacion } from '@/utils/helpers'
import { mensajeError } from '@/utils/errores'

const route = useRoute()
const id = route.params.id
const titulo = ref('')
const invitaciones = ref([])
const loading = ref(true)
const error = ref(null)
const aviso = ref('')
const puedeCompartir = typeof navigator.share === 'function'
const usadas = computed(() => invitaciones.value.filter(i => i.usada).length)

const cargar = async () => {
  loading.value = true
  error.value = null
  try {
    const res = await encuestasService.getInvitaciones(id)
    titulo.value = res.data.titulo
    invitaciones.value = res.data.invitaciones.map(i => ({ ...i, enlace: enlaceInvitacion(id, i.codigo) }))
  } catch (err) {
    error.value = mensajeError(err, 'No pudimos cargar las invitaciones.')
  } finally {
    loading.value = false
  }
}

const texto = () => `Te invito a votar en "${titulo.value}". El enlace sirve para un solo voto.`

const copiar = async (inv) => {
  aviso.value = await copyToClipboard(inv.enlace)
    ? `Enlace ${inv.numero} copiado.`
    : 'No pudimos copiar el enlace. Seleccionalo y copialo a mano.'
}

const compartir = async (inv) => {
  try {
    await navigator.share({ title: titulo.value, text: texto(), url: inv.enlace })
  } catch { /* se canceló */ }
}

const whatsapp = (inv) => `https://wa.me/?text=${encodeURIComponent(`${texto()}\n${inv.enlace}`)}`

const descargar = async () => {
  aviso.value = ''
  try {
    const filas = [
      ['Número', 'Enlace', 'Código', 'Estado'].map(value => ({ value, fontWeight: 'bold' })),
      ...invitaciones.value.map(i => [
        { value: i.numero, type: Number },
        { value: i.enlace, type: String },
        { value: i.codigo, type: String },
        { value: i.usada ? 'Usada' : 'Sin usar', type: String }
      ])
    ]
    await writeXlsxFile(filas, { columns: [{ width: 10 }, { width: 80 }, { width: 36 }, { width: 12 }] })
      .toFile(`invitaciones-encuesta-${id}.xlsx`)
  } catch (err) {
    console.error('Error al generar la planilla:', err)
    aviso.value = 'No pudimos generar la planilla.'
  }
}

onMounted(cargar)
</script>

<template>
  <div class="container inv">
    <router-link :to="`/encuestas/${id}`" class="btn btn-outline-secondary mb-3">
      <ArrowLeft :size="18" aria-hidden="true" /> Ver la encuesta
    </router-link>
    <h1>Invitaciones</h1>
    <LoadingState v-if="loading" text="Cargando las invitaciones…" />
    <div v-else-if="error" class="alert alert-danger" role="alert">
      <p class="mb-2">{{ error }}</p>
      <button type="button" class="btn btn-outline-primary btn-sm" @click="cargar">Reintentar</button>
    </div>
    <template v-else>
      <p>{{ titulo }} · {{ usadas }} de {{ invitaciones.length }} usadas. Cada enlace permite votar una sola vez: mandá uno distinto a cada persona.</p>
      <button type="button" class="btn btn-primary mb-3" @click="descargar">
        <Download :size="18" aria-hidden="true" /> Descargar planilla Excel
      </button>
      <p role="status" aria-live="polite" class="inv-aviso">{{ aviso }}</p>
      <ul class="inv-lista">
        <li v-for="inv in invitaciones" :key="inv.numero" class="card inv-item">
          <div class="inv-datos">
            <strong>Invitación {{ inv.numero }}</strong> · {{ inv.usada ? 'Usada' : 'Sin usar' }}
            <span class="inv-enlace">{{ inv.enlace }}</span>
          </div>
          <div class="inv-acciones">
            <button type="button" class="btn btn-outline-primary" :aria-label="`Copiar enlace ${inv.numero}`" @click="copiar(inv)">
              <Copy :size="18" aria-hidden="true" /> Copiar
            </button>
            <button v-if="puedeCompartir" type="button" class="btn btn-outline-primary" :aria-label="`Compartir enlace ${inv.numero}`" @click="compartir(inv)">
              <Share2 :size="18" aria-hidden="true" /> Compartir
            </button>
            <a class="btn btn-outline-secondary" :href="whatsapp(inv)" target="_blank" rel="noopener noreferrer" :aria-label="`Enviar enlace ${inv.numero} por WhatsApp`">WhatsApp</a>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.inv { max-width: 820px; padding-top: 1.5rem; padding-bottom: 4rem; }
.inv-aviso { min-height: 1.5rem; color: var(--c-ink-2); }
.inv-lista { list-style: none; padding: 0; display: grid; gap: 0.75rem; }
.inv-item { padding: 1rem; display: grid; gap: 0.75rem; }
.inv-datos { min-width: 0; }
.inv-enlace { display: block; overflow-wrap: anywhere; color: var(--c-ink-2); font-size: 0.875rem; user-select: all; }
.inv-acciones { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.inv-acciones .btn { display: inline-flex; align-items: center; gap: 0.4rem; min-height: 44px; }
</style>
