<script setup>
import { ref } from 'vue'
import comentariosService, { CATEGORIAS_DENUNCIA } from '@/services/comentariosService'
import { mensajeError } from '@/utils/errores'
import { mailtoDenuncia } from '@/utils/contacto'

// Cuerpo de modal: parametros = { idEncuesta, idComentario? }
const props = defineProps({
  parametros: { type: Object, required: true }
})

const categoria = ref('')
const detalle = ref('')
const contacto = ref('')
const enviando = ref(false)
const error = ref('')
const numero = ref(null)

const enviar = async () => {
  if (enviando.value) return
  enviando.value = true
  error.value = ''
  try {
    const res = await comentariosService.denunciar(props.parametros.idEncuesta, {
      categoria: categoria.value,
      detalle: detalle.value,
      contacto: contacto.value,
      id_comentario: props.parametros.idComentario
    })
    numero.value = res.numero
  } catch (err) {
    error.value = mensajeError(err, 'No pudimos enviar la denuncia. Probá de nuevo o escribinos por correo.')
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div v-if="numero" class="alert alert-success mb-0" role="status">
    Recibimos tu denuncia con el número <strong>{{ numero }}</strong>. La vamos a revisar según los
    <a href="/reglamento.html#moderacion" target="_blank" rel="noopener">criterios de moderación</a>.
  </div>
  <form v-else @submit.prevent="enviar">
    <label class="form-label" for="den-categoria">Motivo</label>
    <select id="den-categoria" v-model="categoria" class="form-select mb-3" required>
      <option value="" disabled>Elegí un motivo</option>
      <option v-for="(nombre, clave) in CATEGORIAS_DENUNCIA" :key="clave" :value="clave">{{ nombre }}</option>
    </select>
    <label class="form-label" for="den-detalle">Explicá qué pasa</label>
    <textarea id="den-detalle" v-model="detalle" class="form-control mb-3" rows="4" maxlength="2000"></textarea>
    <label class="form-label" for="den-contacto">Correo para responderte (opcional)</label>
    <input id="den-contacto" v-model="contacto" type="email" class="form-control mb-2" maxlength="255">
    <p class="form-text">
      Guardamos la denuncia con la fecha y tu dirección IP. Para un reclamo formal podés
      <a :href="mailtoDenuncia(parametros.idEncuesta)">escribir por correo</a>.
    </p>
    <div v-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
    <button type="submit" class="btn btn-primary" :disabled="enviando">{{ enviando ? 'Enviando…' : 'Enviar denuncia' }}</button>
  </form>
</template>
