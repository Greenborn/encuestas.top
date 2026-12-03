<template>
  <span class="modo-badge" :class="invitacion ? 'is-google' : anonima ? 'is-anonima' : 'is-google'">
    <component :is="invitacion ? Mail : anonima ? UserRound : ShieldCheck" :size="14" aria-hidden="true" />{{ invitacion ? 'Por invitación' : anonima ? 'Sin cuenta' : 'Con Google' }}
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { UserRound, ShieldCheck, Mail } from 'lucide-vue-next'
import { esModoGoogle } from '@/utils/helpers'

const props = defineProps({ modo: { type: String, default: 'google' } })
const invitacion = computed(() => props.modo === 'invitacion')
const anonima = computed(() => !esModoGoogle(props.modo))
</script>

<style scoped>
.modo-badge {
  display: inline-flex; align-items: center; gap: 0.35rem;
  padding: 0.25rem 0.7rem; border-radius: 999px;
  font-size: 0.8125rem; font-weight: 600; line-height: 1.4;
  border: 1px solid var(--c-border); background: var(--c-surface); color: var(--c-ink);
}
.modo-badge.is-anonima { background: var(--c-warning-soft); border-color: transparent; color: #6B4500; }
</style>
