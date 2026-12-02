<template>
  <span class="status-badge" :class="expired ? 'is-closed' : 'is-open'">
    <span class="status-dot" aria-hidden="true"></span>{{ expired ? 'Finalizada' : 'Abierta' }}
  </span>
</template>

<script setup>
defineProps({ expired: { type: Boolean, default: false } })
</script>
