<template>
  <div class="result-bar" :class="{ 'is-highlight': highlight }">
    <div class="result-bar-head">
      <span class="result-bar-label"><span class="result-bar-dot" :style="{ backgroundColor: color }" aria-hidden="true"></span><span class="result-bar-text">{{ label }}</span></span>
      <span class="result-bar-value">{{ formatVotos(votes) }} · {{ formatPercent(percent) }}</span>
    </div>
    <div class="result-bar-track" role="progressbar" :aria-label="label"
         aria-valuemin="0" aria-valuemax="100" :aria-valuenow="pct"
         :aria-valuetext="`${formatVotos(votes)}, ${formatPercent(percent)}`">
      <div class="result-bar-fill" :class="{ 'is-empty': pct === 0 }" :style="{ width: pct + '%', backgroundColor: color }"></div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { formatVotos, formatPercent } from '../../utils/helpers'

const props = defineProps({
  label: { type: String, required: true },
  color: { type: String, default: '#1F4FA3' },
  votes: { type: Number, default: 0 },
  percent: { type: Number, default: 0 },
  highlight: { type: Boolean, default: false }
})
const pct = computed(() => Math.min(100, Math.max(0, Number(props.percent) || 0)))
</script>
