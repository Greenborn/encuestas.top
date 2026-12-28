<script setup>
import { ref } from 'vue'
import { GbImageCropper } from '@greenborn/vue-greenborn-image-editor'
import '@greenborn/vue-greenborn-image-editor/style.css'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { RELACION_PORTADA, leerRecorte } from '@/utils/portadas'

// Cuerpo de modal: parametros = { src (File o URL), recorte?, onConfirmar(recorte) }
const pp = defineProps({
  parametros: { type: Object, required: true }
})
const { ocultar_modal } = useModal()
const cerrar = () => ocultar_modal(pp.parametros._modal_cod)

const seleccion = ref(null) // en píxeles de la imagen mostrada
let natural = null
const contenedor = ref(null)
// Lado mínimo del recorte en px de la imagen: equivale a 32px en pantalla (96x32 con 3:1),
// para que el recuadro nunca quede tan chico que no se pueda tocar para moverlo
const minimo = ref(16)

// Arranca con el encuadre guardado o con la mayor zona 3:1 centrada
const alCargar = ({ ancho, alto }) => {
  natural = { ancho, alto }
  const mostrado = contenedor.value?.querySelector('.gic-imagen')?.getBoundingClientRect().width
  if (mostrado) minimo.value = Math.max(16, Math.round(Math.min(32 * ancho / mostrado, alto, ancho / RELACION_PORTADA)))
  const r = leerRecorte(pp.parametros.recorte)
  if (r) {
    seleccion.value = { x: r.x * ancho, y: r.y * alto, ancho: r.ancho * ancho, alto: r.alto * alto }
    return
  }
  const w = Math.min(ancho, alto * RELACION_PORTADA)
  const h = w / RELACION_PORTADA
  seleccion.value = { x: (ancho - w) / 2, y: (alto - h) / 2, ancho: w, alto: h }
}

const confirmar = () => {
  const s = seleccion.value
  if (!s || !natural) return
  const recorte = { x: s.x / natural.ancho, y: s.y / natural.alto, ancho: s.ancho / natural.ancho, alto: s.alto / natural.alto }
  cerrar()
  pp.parametros.onConfirmar(recorte)
}
</script>

<template>
  <div ref="contenedor">
    <p class="form-text mt-0">Elegí qué parte se ve como portada: arrastrá el recuadro o sus esquinas (o usá las flechas y + / -).</p>
    <GbImageCropper v-model="seleccion" class="recorte-portada" :src="parametros.src" :relacion="RELACION_PORTADA" :minimo="minimo" @cargada="alCargar" />
    <div class="d-flex justify-content-end gap-2 mt-3">
      <button type="button" class="btn btn-outline-secondary" @click="cerrar">Cancelar</button>
      <button type="button" class="btn btn-primary" :disabled="!seleccion" @click="confirmar">Usar este encuadre</button>
    </div>
  </div>
</template>

<style scoped>
/* La portada siempre se encuadra: se ocultan la casilla para desactivarlo y las medidas en píxeles */
.recorte-portada :deep(.gic-activar), .recorte-portada :deep(.gic-estado) { display: none; }

/* Margen alrededor de la imagen para los tiradores. Se usa margen (no padding) para no correr las
   coordenadas del recorte, y clip-path en vez de overflow para que las esquinas sobresalgan:
   el oscurecido queda limitado a la imagen más ese margen. */
.recorte-portada :deep(.gic-marco) {
  align-self: center;
  margin: 24px;
  max-width: calc(100% - 48px);
  overflow: visible;
  clip-path: inset(-24px);
}
/* Deja lugar para el texto y los botones en pantallas bajas */
.recorte-portada :deep(.gic-imagen) { max-height: 45vh; max-height: 45dvh; }

/* Tiradores: 24px hacia afuera y hasta 20px hacia adentro, sin pasar del 25% del recuadro,
   para que siempre quede al menos la mitad central libre para moverlo */
.recorte-portada :deep(.gic-tirador) {
  width: calc(24px + min(20px, 25%));
  height: calc(24px + min(20px, 25%));
  max-width: none;
  max-height: none;
}
.recorte-portada :deep(.gic-tirador-no) { top: -24px; left: -24px; }
.recorte-portada :deep(.gic-tirador-ne) { top: -24px; right: -24px; }
.recorte-portada :deep(.gic-tirador-so) { bottom: -24px; left: -24px; }
.recorte-portada :deep(.gic-tirador-se) { bottom: -24px; right: -24px; }
.recorte-portada :deep(.gic-tirador-no::after) { top: 16px; left: 16px; }
.recorte-portada :deep(.gic-tirador-ne::after) { top: 16px; right: 16px; }
.recorte-portada :deep(.gic-tirador-so::after) { bottom: 16px; left: 16px; }
.recorte-portada :deep(.gic-tirador-se::after) { bottom: 16px; right: 16px; }
</style>
