<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { Chart, ArcElement, PieController, Tooltip, Legend } from 'chart.js'
import { BarChart3, PieChart, Download } from 'lucide-vue-next'
import ResultBar from '@/components/ui/ResultBar.vue'
import { formatVotos, formatPercent, parseResultados } from '@/utils/helpers'
import { urlPortada, leerRecorte } from '@/utils/portadas'

Chart.register(ArcElement, PieController, Tooltip, Legend)

const props = defineProps({
  resultados: { type: [Object, String], default: () => ({}) },
  opciones: { type: Array, required: true },
  exportable: { type: Boolean, default: true },
  // Solo para la imagen descargada
  titulo: { type: String, default: '' },
  portada: { type: String, default: null },
  recorte: { type: [String, Object], default: null }
})

const chartCanvas = ref(null)
let chartInstance = null
const vista = defineModel('vista', { type: String, default: 'barras' }) // 'barras' | 'torta'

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

const estilosImagen = () => {
  const css = getComputedStyle(document.documentElement)
  const ink = css.getPropertyValue('--c-ink').trim() || '#3B1E10'
  const ink2 = css.getPropertyValue('--c-ink-2').trim() || '#52607A'
  const track = css.getPropertyValue('--c-border').trim() || '#E3E6EC'
  const font = "'Figtree Variable', system-ui, sans-serif"
  return { ink, ink2, track, font }
}

// Parte un texto en las líneas que entren en maxW, sin recortar la opción
const partirTexto = (ctx, texto, maxW) => {
  const lineas = []
  let linea = ''
  for (const palabra of String(texto).split(/\s+/).filter(Boolean)) {
    const prueba = linea ? `${linea} ${palabra}` : palabra
    if (ctx.measureText(prueba).width <= maxW) {
      linea = prueba
      continue
    }
    if (linea) lineas.push(linea)
    linea = ''
    // Palabras más anchas que la línea (ej. enlaces) se cortan por caracteres
    for (const letra of palabra) {
      if (linea && ctx.measureText(linea + letra).width > maxW) {
        lineas.push(linea)
        linea = ''
      }
      linea += letra
    }
  }
  if (linea) lineas.push(linea)
  return lineas
}

// La portada llega desde la API (otro origen): sin crossOrigin el canvas no se podría exportar
const cargarPortada = () => new Promise(resolve => {
  if (!props.portada) return resolve(null)
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => resolve(img)
  img.onerror = () => resolve(null) // sin portada la imagen se genera igual, con fondo blanco
  img.src = urlPortada(props.portada, 'full')
})

// Cubre todo el lienzo sin deformar, centrando en la zona elegida al encuadrar
const dibujarFondo = (ctx, img, W, H) => {
  const r = leerRecorte(props.recorte)
  const escala = Math.max(W / img.width, H / img.height)
  const w = img.width * escala, h = img.height * escala
  const centrar = (lienzo, lado, foco) => Math.min(0, Math.max(lienzo - lado, lienzo / 2 - lado * foco))
  ctx.drawImage(img, centrar(W, w, r ? r.x + r.ancho / 2 : 0.5), centrar(H, h, r ? r.y + r.alto / 2 : 0.5), w, h)
}

// Márgenes de la imagen: MARGEN es el fondo visible y RELLENO el aire dentro de cada zona blanca
const MARGEN = 24
const RELLENO = 24
const ANCHO = 900
const ALTO_MAXIMO = 16000
const TRAMO_FONDO = 1200

const punto = (ctx, x, y, color) => {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, 8, 0, Math.PI * 2)
  ctx.fill()
}

// Zona blanca rectangular detrás de un contenido que ocupa de y a y + alto
const zona = (ctx, y, alto) => {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(MARGEN, y - RELLENO, ANCHO - MARGEN * 2, alto + RELLENO * 2)
}

// Lienzo común: fondo, título y total. altoCuerpo es lo que ocupa el gráfico debajo
const crearLienzo = (fondo, altoCuerpo) => {
  const { ink, ink2, font } = estilosImagen()
  const W = ANCHO, pad = MARGEN + RELLENO, lineaTitulo = 42
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')
  const fontTitulo = `800 32px ${font}`
  ctx.font = fontTitulo
  const titulo = partirTexto(ctx, props.titulo, W - pad * 2)
  const altoTitulo = titulo.length ? titulo.length * lineaTitulo + 12 : 0
  const altoEncabezado = altoTitulo + 28
  const inicio = pad + altoEncabezado + RELLENO * 2 + MARGEN
  const alto = inicio + altoCuerpo + pad
  // Los navegadores no exportan lienzos enormes: con muchas opciones la imagen se achica
  const escala = Math.min(1, ALTO_MAXIMO / alto)
  c.width = Math.round(W * escala)
  c.height = Math.round(alto * escala)
  ctx.scale(escala, escala)

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, alto)
  // En imágenes muy altas la portada se repite por tramos, para no ampliarla hasta que no se reconozca
  for (let y = 0; fondo && y < alto; y += TRAMO_FONDO) {
    ctx.save()
    ctx.translate(0, y)
    ctx.beginPath()
    ctx.rect(0, 0, W, alto <= TRAMO_FONDO * 2 ? alto : TRAMO_FONDO)
    ctx.clip()
    dibujarFondo(ctx, fondo, W, alto <= TRAMO_FONDO * 2 ? alto : TRAMO_FONDO)
    ctx.restore()
    if (alto <= TRAMO_FONDO * 2) break
  }
  if (fondo) zona(ctx, pad, altoEncabezado)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = ink
  ctx.font = fontTitulo
  titulo.forEach((linea, n) => ctx.fillText(linea, pad, pad + 30 + n * lineaTitulo))
  ctx.fillStyle = ink2
  ctx.font = `600 20px ${font}`
  ctx.fillText(`Total: ${formatVotos(totalVotos.value)}`, pad, pad + altoTitulo + 20)
  return { c, ctx, W, pad, inicio }
}

const dibujarBarras = (fondo) => {
  const { ink, ink2, track, font } = estilosImagen()
  const rowH = 72
  const { c, ctx, W, pad, inicio } = crearLienzo(fondo, filas.value.length * rowH - 22)
  if (fondo) zona(ctx, inicio, filas.value.length * rowH - 22)
  filas.value.forEach((f, i) => {
    const y = inicio + i * rowH
    punto(ctx, pad + 8, y + 14, f.color)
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

// La leyenda de pantalla es HTML, así que la imagen dibuja la torta y sus referencias
const dibujarTorta = (fondo) => {
  const { ink, ink2, font } = estilosImagen()
  const fontLabel = `600 22px ${font}`
  const radio = 210, lineH = 28
  const medida = document.createElement('canvas').getContext('2d')
  medida.font = fontLabel
  const items = filas.value.map(f => {
    const lineas = partirTexto(medida, f.label, 900 - (MARGEN + RELLENO) * 2 - 28 - 240)
    return { ...f, lineas, alto: Math.max(1, lineas.length) * lineH + 16 }
  })
  // El último ítem no necesita separación debajo
  const altoLeyenda = items.reduce((s, i) => s + i.alto, 0) - 16
  const separacion = RELLENO * 2 + MARGEN
  const { c, ctx, W, pad, inicio } = crearLienzo(fondo, radio * 2 + separacion + altoLeyenda)
  const inicioLeyenda = inicio + radio * 2 + separacion
  if (fondo) {
    zona(ctx, inicio, radio * 2)
    zona(ctx, inicioLeyenda, altoLeyenda)
  }

  const cx = W / 2, cy = inicio + radio
  const porciones = filasTorta.value
  let angulo = -Math.PI / 2
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 3
  porciones.forEach(f => {
    const fin = angulo + (f.votos / totalVotos.value) * Math.PI * 2
    ctx.fillStyle = f.color
    ctx.beginPath()
    if (porciones.length > 1) ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, radio, angulo, fin)
    ctx.closePath()
    ctx.fill()
    if (porciones.length > 1) ctx.stroke()
    angulo = fin
  })

  let y = inicioLeyenda
  items.forEach(f => {
    punto(ctx, pad + 8, y + 14, f.color)
    ctx.fillStyle = ink
    ctx.font = fontLabel
    ctx.textAlign = 'left'
    f.lineas.forEach((linea, n) => ctx.fillText(linea, pad + 28, y + 22 + n * lineH))
    ctx.fillStyle = ink2
    ctx.font = `500 20px ${font}`
    ctx.textAlign = 'right'
    ctx.fillText(`${formatVotos(f.votos)} · ${formatPercent(f.porcentaje)}`, W - pad, y + 22)
    y += f.alto
  })
  return c
}

const descargarGrafico = async () => {
  const fondo = await cargarPortada()
  descargar(enTorta.value ? dibujarTorta(fondo) : dibujarBarras(fondo))
}

// El modal de compartir descarga con esta misma función, para que la imagen sea idéntica
defineExpose({ descargarGrafico, sinVotos })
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
