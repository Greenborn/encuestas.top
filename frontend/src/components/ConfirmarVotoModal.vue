<template>
  <div>
    <p class="mb-3">Vas a votar por esta opción:</p>
    <div class="cv-opcion">
      <span class="cv-dot" :style="{ backgroundColor: opcion.color }" aria-hidden="true"></span>
      <span class="cv-texto">{{ opcion.texto_opcion }}</span>
    </div>
    <p class="cv-nota mb-0">Después no vas a poder cambiarlo.</p>
    <p class="form-text">Al votar se registra tu dirección IP para evitar abusos; no se muestra en el sitio. <a href="/politica-privacidad.html" target="_blank" rel="noopener">Privacidad</a>.</p>
    <div class="cv-footer">
      <button type="button" class="btn btn-outline-secondary" @click="onCancel">Cancelar</button>
      <button type="button" class="btn btn-primary" autofocus @click="onConfirm">Confirmar voto</button>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'

// Cuerpo de modal: parametros = { opcion, onConfirm, onCancel }
const props = defineProps({
  parametros: { type: Object, required: true }
})
if (typeof props.parametros.onCancel !== 'function') {
  throw new Error('ConfirmarVotoModal: parametros.onCancel debe ser una función')
}
const { ocultar_modal } = useModal()
const opcion = computed(() => props.parametros.opcion)
const cerrar = () => ocultar_modal(props.parametros._modal_cod)

// El modal manager no avisa al cerrar con la X o el fondo: por eso onCancel también se
// ejecuta al desmontar si el usuario no eligió Confirmar ni Cancelar.
let decidido = false
const onConfirm = () => { decidido = true; cerrar(); props.parametros.onConfirm() }
const onCancel = () => { decidido = true; cerrar(); props.parametros.onCancel() }
onBeforeUnmount(() => {
  if (!decidido) props.parametros.onCancel()
})
</script>

<style scoped>
.cv-opcion {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--c-border);
  border-radius: var(--radius);
  background: var(--c-accent-soft);
  font-weight: 600;
}
.cv-dot {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
}
.cv-footer { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
.cv-texto { overflow-wrap: anywhere; }
.cv-nota { margin-top: 0.75rem; color: var(--c-ink-2); font-size: 0.9rem; }
</style>
