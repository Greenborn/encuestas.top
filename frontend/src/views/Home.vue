<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { Search, PlusCircle, Vote, Share2, ShieldCheck, ArrowRight } from 'lucide-vue-next'
import EncuestasExplorer from '@/components/EncuestasExplorer.vue'
import FeedEncuestas from '@/components/FeedEncuestas.vue'
import ResultBar from '@/components/ui/ResultBar.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { OPTION_COLORS } from '@/utils/helpers'

// En celular el listado corto se reemplaza por el feed con scroll infinito
const consulta = window.matchMedia('(max-width: 575.98px)')
const esCelular = ref(consulta.matches)
const alCambiar = (e) => { esCelular.value = e.matches }
consulta.addEventListener('change', alCambiar)
onBeforeUnmount(() => consulta.removeEventListener('change', alCambiar))

// Encuesta ilustrativa: solo para mostrar cómo se ve, no son datos reales.
const ejemplo = [
  { label: 'Mate amargo', votes: 12, percent: 48, color: OPTION_COLORS[0] },
  { label: 'Mate dulce', votes: 8, percent: 32, color: OPTION_COLORS[1] },
  { label: 'Mate cocido', votes: 5, percent: 20, color: OPTION_COLORS[2] }
]
</script>

<template>
  <div class="home">
    <section class="hero" aria-labelledby="hero-title">
      <div class="container">
        <div class="row align-items-center gy-4 gx-lg-5">
          <div class="col-lg-6">
            <p class="hero-eyebrow">Encuestas para charlar en serio (o no tanto)</p>
            <h1 id="hero-title" class="hero-title">¿Vos qué opinás?</h1>
            <p class="hero-lead">
              Creá una encuesta en minutos, compartila con quien quieras y mirá los resultados a medida que llegan los votos.
            </p>
            <div class="hero-actions">
              <router-link to="/encuestas" class="btn btn-primary btn-lg">
                <Search :size="20" aria-hidden="true" /> Ver encuestas
              </router-link>
              <router-link to="/encuestas/nueva" class="btn btn-outline-primary btn-lg">
                <PlusCircle :size="20" aria-hidden="true" /> Crear encuesta
              </router-link>
            </div>
          </div>
          <div class="col-lg-6">
            <figure class="sample" aria-label="Ejemplo ilustrativo de una encuesta">
              <div class="sample-top">
                <span class="sample-tag">Ejemplo</span>
                <StatusBadge :expired="false" />
              </div>
              <figcaption class="sample-question">¿Cómo tomás el mate?</figcaption>
              <div class="sample-bars">
                <ResultBar
                  v-for="(o, i) in ejemplo"
                  :key="o.label"
                  :label="o.label"
                  :color="o.color"
                  :votes="o.votes"
                  :percent="o.percent"
                  :highlight="i === 0"
                />
              </div>
              <p class="sample-note">Así se ven los resultados de una encuesta. Los datos son de muestra.</p>
            </figure>
          </div>
        </div>
      </div>
    </section>

    <section class="explorer-section">
      <div class="container">
        <FeedEncuestas v-if="esCelular" />
        <EncuestasExplorer v-else compact />
      </div>
    </section>

    <section class="steps" aria-labelledby="steps-title">
      <div class="container">
        <h2 id="steps-title" class="section-title">Cómo funciona</h2>
        <ol class="steps-list">
          <li class="step">
            <span class="step-icon"><Search :size="22" aria-hidden="true" /></span>
            <h3>Explorá</h3>
            <p>Descubrí encuestas públicas sobre temas variados y buscá las que te interesen.</p>
          </li>
          <li class="step">
            <span class="step-icon"><Vote :size="22" aria-hidden="true" /></span>
            <h3>Votá</h3>
            <p>Elegí la opción que más te representa. Tu voz cuenta y suma al resultado.</p>
          </li>
          <li class="step">
            <span class="step-icon"><Share2 :size="22" aria-hidden="true" /></span>
            <h3>Compartí</h3>
            <p>Mandá la encuesta a tus amigos y en redes para conocer más opiniones.</p>
          </li>
        </ol>
      </div>
    </section>

    <section class="privacy" aria-labelledby="privacy-title">
      <div class="container">
        <div class="privacy-card">
          <span class="step-icon"><ShieldCheck :size="22" aria-hidden="true" /></span>
          <div>
            <h2 id="privacy-title" class="privacy-title">Tu privacidad</h2>
            <p>
              En las encuestas con Google, el email solo se usa para validar tu usuario y evitar votos repetidos <small>(en la medida de lo posible)</small>, y no te pedimos tu nombre real: para comentar elegís un apodo.
            </p>
            <p class="privacy-extra">
              En las encuestas sin cuenta no pedimos nombre ni correo: guardamos un identificador en tu navegador para contar un voto por navegador, y sus resultados son orientativos.
              <router-link to="/privacidad-encuestas">Ver detalles de privacidad</router-link>
            </p>
          </div>
        </div>
      </div>
    </section>

    <section class="cta" aria-labelledby="cta-title">
      <div class="container">
        <div class="cta-box">
          <div>
            <h2 id="cta-title" class="cta-title">¿Tenés algo para preguntar?</h2>
            <p class="cta-text">Creá tu propia encuesta en minutos y empezá a recibir votos.</p>
          </div>
          <router-link to="/encuestas/nueva" class="btn btn-primary btn-lg">
            Crear mi primera encuesta <ArrowRight :size="20" aria-hidden="true" />
          </router-link>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; }

.hero { padding: 3rem 0 3.5rem; background: linear-gradient(120deg, #FFE9A8 0%, #FFD3A3 50%, #FFB8A0 100%); border-bottom: 1px solid var(--c-border); }
.hero-eyebrow { color: var(--c-primary); font-weight: 600; margin-bottom: 0.75rem; }
.hero-title { font-size: clamp(2.5rem, 7vw, 4rem); font-weight: 800; letter-spacing: -0.03em; margin-bottom: 1rem; }
.hero-lead { font-size: 1.2rem; color: var(--c-ink-2); max-width: 34rem; margin-bottom: 1.75rem; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 0.75rem; }

.sample {
  margin: 0;
  background: var(--c-surface);
  border: 1px solid var(--c-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  padding: 1.5rem;
}
.sample-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.sample-tag {
  font-size: 0.8125rem;
  font-weight: 700;
  color: var(--c-ink);
  border: 1px dashed var(--c-ink-2);
  border-radius: 999px;
  padding: 0.15rem 0.7rem;
}
.sample-question { font-size: 1.35rem; font-weight: 700; color: var(--c-ink); margin-bottom: 1.25rem; }
.sample-bars { display: grid; gap: 1rem; }
.sample-note { margin: 1.25rem 0 0; font-size: 0.875rem; color: var(--c-ink-2); }

.explorer-section { padding: 3.5rem 0 1rem; }

.section-title { font-size: 1.75rem; margin-bottom: 1.5rem; }
.steps { padding: 3rem 0 1rem; }
.steps-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 1rem; grid-template-columns: 1fr; }
.step { background: var(--c-surface); border: 1px solid var(--c-border); border-radius: var(--radius); padding: 1.5rem; }
.step h3 { margin-bottom: 0.4rem; }
.step p { margin: 0; color: var(--c-ink-2); }
.step-icon {
  display: inline-flex; align-items: center; justify-content: center;
  width: 44px; height: 44px; margin-bottom: 0.9rem;
  border-radius: var(--radius-sm); background: var(--c-accent-soft); color: var(--c-primary);
  flex-shrink: 0;
}

.privacy { padding: 2rem 0 1rem; }
.privacy-card {
  display: flex; gap: 1rem; align-items: flex-start;
  border-left: 4px solid var(--c-accent);
  background: var(--c-surface);
  border-radius: var(--radius);
  border-top: 1px solid var(--c-border); border-right: 1px solid var(--c-border); border-bottom: 1px solid var(--c-border);
  padding: 1.5rem;
}
.privacy-card .step-icon { margin-bottom: 0; }
.privacy-title { font-size: 1.25rem; margin-bottom: 0.4rem; }
.privacy-card p { margin: 0; color: var(--c-ink-2); max-width: 46rem; }

.privacy-extra { margin-top: 0.75rem !important; }
.privacy-card a { display: inline-block; min-height: 44px; line-height: 44px; }

.cta { padding: 2rem 0 0; }
.cta-box {
  display: flex; flex-direction: column; gap: 1.25rem; align-items: flex-start;
  background: var(--c-surface); border: 1px solid var(--c-border);
  border-radius: var(--radius-lg); padding: 2rem;
}
.cta-title { font-size: 1.6rem; margin-bottom: 0.35rem; }
.cta-text { margin: 0; color: var(--c-ink-2); }

@media (min-width: 768px) {
  .hero { padding: 4.5rem 0 5rem; }
  .steps-list { grid-template-columns: repeat(3, 1fr); }
  .cta-box { flex-direction: row; align-items: center; justify-content: space-between; padding: 2.5rem; }
}
@media (max-width: 575.98px) {
  .hero-actions .btn { width: 100%; }
  .cta-box .btn { width: 100%; }
  .privacy-card { flex-direction: column; }
}
</style>
