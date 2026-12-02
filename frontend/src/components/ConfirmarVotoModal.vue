<template>
  <BaseModal title="Confirmá tu voto" size="sm" @close="onCancel">
    <p class="mb-3">Vas a votar por esta opción:</p>
    <div class="cv-opcion">
      <span class="cv-dot" :style="{ backgroundColor: opcion.color }" aria-hidden="true"></span>
      <span class="cv-texto">{{ opcion.texto_opcion }}</span>
    </div>
    <p class="cv-nota mb-0">Después no vas a poder cambiarlo.</p>
    <template #footer>
      <button type="button" class="btn btn-outline-secondary" @click="onCancel">Cancelar</button>
      <button type="button" class="btn btn-primary" autofocus @click="onConfirm">Confirmar voto</button>
    </template>
  </BaseModal>
</template>

<script setup>
import BaseModal from '@/components/ui/BaseModal.vue'

defineProps({
  opcion: { type: Object, required: true }
})
const emit = defineEmits(['confirm', 'cancel'])
const onConfirm = () => emit('confirm')
const onCancel = () => emit('cancel')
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
.cv-texto { overflow-wrap: anywhere; }
.cv-nota { margin-top: 0.75rem; color: var(--c-ink-2); font-size: 0.9rem; }
</style>
