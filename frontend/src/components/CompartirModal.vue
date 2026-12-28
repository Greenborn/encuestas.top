<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { Link as LinkIcon, Check, Download } from 'lucide-vue-next'
import html2canvas from 'html2canvas'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import WhatsappIcon from '@/assets/icons/whatsapp.svg'
import TwitterIcon from '@/assets/icons/x.png'
import FacebookIcon from '@/assets/icons/facebook.webp'
import RedditIcon from '@/assets/icons/reddit.svg'
import { copyToClipboard, enlaceEncuesta } from '@/utils/helpers'
import PortadaEncuesta from '@/components/ui/PortadaEncuesta.vue'

// Cuerpo de modal: parametros = { encuesta, grafico? (componente opcional con el gráfico) }
const pp = defineProps({
  parametros: { type: Object, required: true }
})
const { ocultar_modal } = useModal()
const encuesta = computed(() => pp.parametros.encuesta)
const GraficoComp = computed(() => pp.parametros.grafico || null)
const props = { get encuesta() { return pp.parametros.encuesta } }
const cerrar = () => ocultar_modal(pp.parametros._modal_cod)

const copiadoExitoso = ref(false)
const descargandoImagen = ref(false)
const aviso = ref(null)
const graficoRef = ref(null)
let timer = null

const porInvitacion = computed(() => props.encuesta.modo === 'invitacion')
const invitaTexto = computed(() => porInvitacion.value ? (props.encuesta.privada ? 'Mirá esta encuesta:' : 'Mirá los resultados de esta encuesta:') : '¡Votá en esta encuesta!')
const urlEncuesta = computed(() => enlaceEncuesta(props.encuesta.id_encuesta))

const handleCopiarEnlace = async () => {
  aviso.value = null
  const success = await copyToClipboard(urlEncuesta.value)
  if (success) {
    copiadoExitoso.value = true
    clearTimeout(timer)
    timer = setTimeout(() => { copiadoExitoso.value = false }, 2000)
  } else {
    aviso.value = 'No pudimos copiar el enlace. Seleccionalo y copialo a mano.'
  }
}

const abrir = (url) => window.open(url, '_blank', 'noopener,noreferrer')

const handleCompartirWhatsApp = () => {
  const texto = encodeURIComponent(`${invitaTexto.value} ${props.encuesta.titulo}\n\n${urlEncuesta.value}`)
  abrir(`https://wa.me/?text=${texto}`)
}

const handleCompartirTwitter = () => {
  const texto = encodeURIComponent(`${invitaTexto.value} ${props.encuesta.titulo}`)
  const url = encodeURIComponent(urlEncuesta.value)
  abrir(`https://twitter.com/intent/tweet?text=${texto}&url=${url}`)
}

const handleCompartirFacebook = () => {
  abrir(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(urlEncuesta.value)}`)
}

const handleCompartirReddit = () => {
  const titulo = encodeURIComponent(`${invitaTexto.value} ${props.encuesta.titulo}`)
  const url = encodeURIComponent(urlEncuesta.value)
  abrir(`https://www.reddit.com/submit?url=${url}&title=${titulo}`)
}

const handleDescargarImagen = async () => {
  if (descargandoImagen.value) return
  aviso.value = null
  descargandoImagen.value = true
  try {
    const graficoEl = graficoRef.value
    if (!graficoEl || !graficoEl.firstElementChild) throw new Error('No hay gráfico para capturar')
    const canvas = await html2canvas(graficoEl, { backgroundColor: '#ffffff', scale: 2 })
    const link = document.createElement('a')
    link.download = `encuesta-${props.encuesta.id_encuesta}-resultados.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  } catch (error) {
    console.error('Error al generar la imagen:', error)
    aviso.value = 'No pudimos generar la imagen. Intentá de nuevo.'
  } finally {
    descargandoImagen.value = false
  }
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div>
    <div class="cm-preview">
      <PortadaEncuesta :nombre="encuesta.portada" :recorte="encuesta.portada_recorte" class="mb-3" />
      <h3 class="cm-titulo">{{ encuesta.titulo }}</h3>
      <p v-if="encuesta.descripcion" class="cm-descripcion">{{ encuesta.descripcion }}</p>
    </div>

    <div v-if="aviso" class="alert alert-warning" role="alert">{{ aviso }}</div>

    <div v-if="porInvitacion" class="alert alert-info" role="note">
      Este enlace solo permite ver la encuesta, no votar.
      <router-link v-if="encuesta.es_propietario" :to="`/encuestas/${encuesta.id_encuesta}/invitaciones`">Para invitar a votar, usá los enlaces de invitación.</router-link>
    </div>

    <section class="cm-seccion">
      <h3 class="cm-seccion-titulo">Compartir por enlace</h3>
      <div class="input-group">
        <input type="text" class="form-control" :value="urlEncuesta" readonly aria-label="Enlace de la encuesta">
        <button class="btn btn-outline-primary" type="button" @click="handleCopiarEnlace">
          <Check v-if="copiadoExitoso" :size="18" aria-hidden="true" />
          <LinkIcon v-else :size="18" aria-hidden="true" />
          <span class="ms-1" role="status">{{ copiadoExitoso ? 'Copiado' : 'Copiar' }}</span>
        </button>
      </div>
    </section>

    <section class="cm-seccion">
      <h3 class="cm-seccion-titulo">Compartir en redes</h3>
      <div class="cm-redes">
        <button type="button" class="btn btn-outline-secondary cm-red" @click="handleCompartirWhatsApp">
          <img :src="WhatsappIcon" alt="" width="28" height="28" class="cm-icono">WhatsApp
        </button>
        <button type="button" class="btn btn-outline-secondary cm-red" @click="handleCompartirTwitter">
          <img :src="TwitterIcon" alt="" width="28" height="28" class="cm-icono cm-icono-x">X
        </button>
        <button type="button" class="btn btn-outline-secondary cm-red" @click="handleCompartirFacebook">
          <img :src="FacebookIcon" alt="" width="28" height="28" class="cm-icono">Facebook
        </button>
        <button type="button" class="btn btn-outline-secondary cm-red" @click="handleCompartirReddit">
          <img :src="RedditIcon" alt="" width="28" height="28" class="cm-icono">Reddit
        </button>
      </div>
    </section>

    <div v-if="GraficoComp" ref="graficoRef" class="cm-captura">
      <component :is="GraficoComp" />
    </div>

    <section v-if="GraficoComp" class="cm-seccion">
      <h3 class="cm-seccion-titulo">Descargar como imagen</h3>
      <button type="button" class="btn btn-primary w-100" :disabled="descargandoImagen" @click="handleDescargarImagen">
        <span v-if="descargandoImagen" class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
        <Download v-else :size="18" class="me-2" aria-hidden="true" />
        {{ descargandoImagen ? 'Generando imagen' : 'Descargar imagen' }}
      </button>
    </section>

    <div class="cm-footer">
      <button type="button" class="btn btn-outline-secondary" @click="cerrar">Cerrar</button>
    </div>
  </div>
</template>

<style scoped>
.cm-footer { display: flex; justify-content: flex-end; margin-top: 1rem; }
.cm-preview {
  background: var(--c-accent-soft);
  border-radius: var(--radius);
  padding: 1rem;
  margin-bottom: 1.25rem;
}
.cm-titulo { font-size: 1.1rem; margin: 0 0 0.25rem; overflow-wrap: anywhere; }
.cm-descripcion { color: var(--c-ink-2); margin: 0; overflow-wrap: anywhere; }
.cm-seccion { margin-bottom: 1.25rem; }
.cm-seccion-titulo { font-size: 1rem; font-weight: 600; margin-bottom: 0.5rem; }
.cm-redes { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 0.5rem; }
.cm-red { display: flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 44px; }
.cm-icono { width: 28px; height: 28px; object-fit: contain; }
.cm-icono-x { object-fit: cover; }
.cm-captura { background: var(--c-surface); margin-bottom: 1.25rem; }
</style>
