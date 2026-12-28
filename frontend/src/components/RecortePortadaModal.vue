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

// Arranca con el encuadre guardado o con la mayor zona 3:1 centrada
const alCargar = ({ ancho, alto }) => {
  natural = { ancho, alto }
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
  <div>
    <p class="form-text mt-0">Elegí qué parte se ve como portada: arrastrá el recuadro o sus esquinas (o usá las flechas y + / -).</p>
    <GbImageCropper v-model="seleccion" class="recorte-portada" :src="parametros.src" :relacion="RELACION_PORTADA" @cargada="alCargar" />
    <div class="d-flex justify-content-end gap-2 mt-3">
      <button type="button" class="btn btn-outline-secondary" @click="cerrar">Cancelar</button>
      <button type="button" class="btn btn-primary" :disabled="!seleccion" @click="confirmar">Usar este encuadre</button>
    </div>
  </div>
</template>

<style scoped>
/* La portada siempre se encuadra: se ocultan la casilla para desactivarlo y las medidas en píxeles */
.recorte-portada :deep(.gic-activar), .recorte-portada :deep(.gic-estado) { display: none; }
.recorte-portada :deep(.gic-marco) { align-self: center; }
</style>
