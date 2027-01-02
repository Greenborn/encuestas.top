<script setup>
// Elegir o cambiar el apodo: en el perfil y donde haga falta para publicar.
// El servidor valida; al guardar se avisa al resto de la página con un evento.
import { ref, watch } from 'vue'
import perfilService from '@/services/perfilService'
import { mensajeError, codigoError } from '@/utils/errores'

const props = defineProps({ actual: { type: String, default: '' } })
const emit = defineEmits(['guardado'])

const id = `apodo-${Math.random().toString(36).slice(2, 8)}`
const apodo = ref(props.actual)
const guardando = ref(false)
const error = ref('')
const listo = ref(false)

watch(() => props.actual, (v) => { apodo.value = v })

const guardar = async () => {
  if (guardando.value) return
  guardando.value = true
  error.value = ''
  listo.value = false
  try {
    apodo.value = await perfilService.definirApodo(apodo.value)
    listo.value = true
    emit('guardado', apodo.value)
    window.dispatchEvent(new Event('encuestas_top_apodo'))
  } catch (err) {
    error.value = codigoError(err) === 'INVALID_NICKNAME' ? err.response.data.message : mensajeError(err)
  }
  guardando.value = false
}
</script>

<template>
  <form @submit.prevent="guardar">
    <label :for="id" class="form-label">{{ actual ? 'Tu apodo' : 'Elegí un apodo' }}</label>
    <div class="input-group">
      <input :id="id" v-model="apodo" type="text" class="form-control" minlength="3" maxlength="30" autocomplete="off" required
        :aria-describedby="`${id}-ayuda`">
      <button type="submit" class="btn btn-primary" :disabled="guardando || !apodo.trim()">
        {{ guardando ? 'Guardando…' : 'Guardar apodo' }}
      </button>
    </div>
    <p :id="`${id}-ayuda`" class="form-text">
      Es el nombre que ven los demás junto a tus comentarios, también en los que ya publicaste. No hace falta que sea
      tu nombre real. De 3 a 30 caracteres: letras, números, espacios, puntos y guiones.
    </p>
    <p v-if="error" class="alert alert-danger py-1 px-2" role="alert">{{ error }}</p>
    <p v-else-if="listo" class="alert alert-success py-1 px-2" role="status">Apodo guardado.</p>
  </form>
</template>
