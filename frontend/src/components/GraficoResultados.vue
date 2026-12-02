<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { Chart, ArcElement, PieController, Tooltip, Legend } from 'chart.js'
import { BarChart3, PieChart, Download } from 'lucide-vue-next'
import ResultBar from '@/components/ui/ResultBar.vue'
import { formatVotos, formatPercent, parseResultados } from '@/utils/helpers'

Chart.register(ArcElement, PieController, Tooltip, Legend)

const props = defineProps({
  resultados: { type: [Object, String], default: () => ({}) },
  opciones: { type: Array, required: true },
  exportable: { type: Boolean, default: true }
})

const chartCanvas = ref(null)
let chartInstance = null
const vista = ref('barras') // 'barras' | 'torta'

const resultadosObj = computed(() => parseResultados(props.resultados))

const totalVotos = computed(() =>
  props.opciones.reduce((s, o) => s + (Number(resultadosObj.value[o.id_opcion]?.votos) || 0), 0)
)

const filas = computed(() => {
  const total = totalVotos.value
  return props.opciones
    .map(o => {
      const votos = Number(resultadosObj.value[o.id_opcion]?.votos) || 0
      return {
        id: o.id_opcion,
        label: o.texto_opcion,
        color: o.color,
        votos,
        porcentaje: total > 0 ? (votos / total) * 100 : 0
      }
    })
    .sort((a, b) => b.votos - a.votos)
})

const maxVotos = computed(() => (filas.value[0] ? filas.value[0].votos : 0))
const filasTorta = computed(() => filas.value.filter(f => f.votos > 0))
const sinVotos = computed(() => totalVotos.value === 0)
const enTorta = computed(() => vista.value === 'torta' && !sinVotos.value)

const destruirGrafico = () => {
  if (chartInstance) {
    chartInstance.destroy()
    chartInstance = null
  }
}

const crearGrafico = async () => {
  destruirGrafico()
  if (!enTorta.value) return
  await nextTick()
  if (!chartCanvas.value) return
  const datos = filasTorta.value
  chartInstance = new Chart(chartCanvas.value.getContext('2d'), {
    type: 'pie',
    data: {
      labels: datos.map(f => f.label),
      datasets: [{
        label: 'Votos',
        data: datos.map(f => f.votos),
        backgroundColor: datos.map(f => f.color),
        borderColor: '#ffffff',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : undefined,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => {
              const f = datos[ctx.dataIndex]
              return `${f.label}: ${formatVotos(f.votos)} (${formatPercent(f.porcentaje)})`
            }
          }
        }
      }
    }
  })
}

watch([vista, filas], crearGrafico)
onMounted(crearGrafico)
onBeforeUnmount(destruirGrafico)

const descargar = (canvas) => {
  const link = document.createElement('a')
  link.download = 'resultados-encuesta.png'
  link.href = canvas.toDataURL('image/png')
  link.click()
}

const conFondo = (src) => {
  const out = document.createElement('canvas')
  out.width = src.width
  out.height = src.height
  const ctx = out.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(src, 0, 0)
  return out
}

const dibujarBarras = () => {
  const css = getComputedStyle(document.documentElement)
  const ink = css.getPropertyValue('--c-ink').trim() || '#14213D'
  const ink2 = css.getPropertyValue('--c-ink-2').trim() || '#52607A'
  const track = css.getPropertyValue('--c-border').trim() || '#E3E6EC'
  const font = "'Figtree Variable', system-ui, sans-serif"
  const W = 900, pad = 40, rowH = 72
  const H = pad * 2 + 40 + filas.value.length * rowH
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = ink2
  ctx.font = `600 20px ${font}`
  ctx.textAlign = 'left'
  ctx.fillText(`Total: ${formatVotos(totalVotos.value)}`, pad, pad + 20)
  filas.value.forEach((f, i) => {
    const y = pad + 40 + i * rowH
    ctx.fillStyle = f.color
    ctx.beginPath()
    ctx.arc(pad + 8, y + 14, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = ink
    ctx.font = `600 22px ${font}`
    ctx.textAlign = 'left'
    let texto = f.label
    const maxW = W - pad * 2 - 260
    while (texto.length > 1 && ctx.measureText(texto).width > maxW) texto = texto.slice(0, -1)
    if (texto !== f.label) texto = texto.trimEnd() + '…'
    ctx.fillText(texto, pad + 28, y + 22)
    ctx.fillStyle = ink2
    ctx.font = `500 20px ${font}`
    ctx.textAlign = 'right'
    ctx.fillText(`${formatVotos(f.votos)} · ${formatPercent(f.porcentaje)}`, W - pad, y + 22)
    const bw = W - pad * 2
    ctx.fillStyle = track
    ctx.fillRect(pad, y + 36, bw, 14)
    ctx.fillStyle = f.color
    ctx.fillRect(pad, y + 36, bw * (f.porcentaje / 100), 14)
  })
  return c
}

const descargarGrafico = () => {
  if (enTorta.value && chartCanvas.value) descargar(conFondo(chartCanvas.value))
  else descargar(dibujarBarras())
}
</script>

<template>
  <div class="grafico">
    <div class="grafico-header">
      <p class="grafico-total">
        <span class="grafico-total-label">Total:</span>
        <strong>{{ formatVotos(totalVotos) }}</strong>
      </p>

      <div v-if="exportable && !sinVotos" class="grafico-controles">
        <div class="btn-group" role="group" aria-label="Tipo de gráfico">
          <button type="button" class="btn btn-sm" :class="vista === 'barras' ? 'btn-primary' : 'btn-outline-primary'"
            :aria-pressed="vista === 'barras'" @click="vista = 'barras'">
            <BarChart3 :size="18" aria-hidden="true" /> Barras
          </button>
          <button type="button" class="btn btn-sm" :class="vista === 'torta' ? 'btn-primary' : 'btn-outline-primary'"
            :aria-pressed="vista === 'torta'" @click="vista = 'torta'">
            <PieChart :size="18" aria-hidden="true" /> Torta
          </button>
        </div>
        <button type="button" class="btn btn-sm btn-outline-secondary" @click="descargarGrafico">
          <Download :size="18" aria-hidden="true" /> Descargar imagen
        </button>
      </div>
    </div>

    <p v-if="sinVotos" class="grafico-vacio">Todavía no hay votos. Cuando alguien vote, los resultados aparecen acá.</p>

    <div v-if="enTorta" class="grafico-wrapper">
      <canvas ref="chartCanvas" role="img"
        :aria-label="'Gráfico de torta: ' + filasTorta.map(f => `${f.label} ${formatPercent(f.porcentaje)}`).join(', ')"></canvas>
    </div>

    <div class="grafico-lista">
      <ResultBar v-for="f in filas" :key="f.id" :label="f.label" :color="f.color" :votes="f.votos"
        :percent="f.porcentaje" :highlight="f.votos > 0 && f.votos === maxVotos" />
    </div>
  </div>
</template>

<style scoped>
.grafico-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
  margin-bottom: 1.25rem;
}
.grafico-total { margin: 0; color: var(--c-ink); }
.grafico-total-label { color: var(--c-ink-2); margin-right: 0.25rem; }
.grafico-controles { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.grafico-controles .btn { display: inline-flex; align-items: center; gap: 0.4rem; }
.grafico-vacio { color: var(--c-ink-2); margin: 0 0 1rem; }
.grafico-wrapper { max-width: 420px; margin: 0 auto 1.5rem; }
.grafico-wrapper canvas { max-width: 100%; }
</style>
