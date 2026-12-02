<template>
  <div class="empty-state">
    <div v-if="$slots.icon" class="empty-state-icon" aria-hidden="true"><slot name="icon" /></div>
    <h2 v-if="title" class="empty-state-title">{{ title }}</h2>
    <p v-if="text" class="empty-state-text">{{ text }}</p>
    <div v-if="$slots.default" class="empty-state-actions"><slot /></div>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: '' },
  text: { type: String, default: '' }
})
</script>
