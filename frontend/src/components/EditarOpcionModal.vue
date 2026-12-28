<script setup>
import { ref } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import aportesService from '@/services/aportesService'
import { mensajeError } from '@/utils/errores'

// Editar una opción propuesta y aprobarla. parametros = { idEncuesta, propuesta, onAprobada }
const props = defineProps({ parametros: { type: Object, required: true } })
const { ocultar_modal } = useModal()

const texto = ref(props.parametros.propuesta.texto_opcion)
const guardando = ref(false)
const error = ref('')
const cerrar = () => ocultar_modal(props.parametros._modal_cod)

const guardar = async () => {
  if (guardando.value) return
  error.value = ''
  if (!texto.value.trim()) { error.value = 'Escribí el texto de la opción.'; return }
  guardando.value = true
  try {
    await aportesService.aprobar(props.parametros.idEncuesta, props.parametros.propuesta.id, texto.value.trim())
    cerrar()
    props.parametros.onAprobada?.()
  } catch (err) {
    error.value = mensajeError(err, 'No pudimos aprobar la opción. Probá de nuevo en unos instantes.')
  } finally {
    guardando.value = false
  }
}
</script>

<template>
  <form @submit.prevent="guardar">
    <div class="mb-3">
      <label for="editar-opcion-texto" class="form-label">Texto de la opción</label>
      <input id="editar-opcion-texto" v-model="texto" type="text" class="form-control" maxlength="255" required>
    </div>
    <div v-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
    <div class="d-flex justify-content-end gap-2">
      <button type="button" class="btn btn-outline-secondary" :disabled="guardando" @click="cerrar">Cancelar</button>
      <button type="submit" class="btn btn-primary" :disabled="guardando">{{ guardando ? 'Guardando…' : 'Guardar y aprobar' }}</button>
    </div>
  </form>
</template>
