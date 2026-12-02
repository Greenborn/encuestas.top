<template>
  <Teleport to="body">
    <div class="bm-backdrop" :style="{ zIndex }" @mousedown.self="onBackdrop">
      <div ref="dialogEl" class="bm-dialog" :class="`bm-${size}`" role="dialog" aria-modal="true"
           :aria-labelledby="titleId" :aria-busy="busy ? 'true' : null" tabindex="-1">
        <header class="bm-header">
          <h2 :id="titleId" class="bm-title">{{ title }}</h2>
          <button type="button" class="bm-close" aria-label="Cerrar" :disabled="busy" @click="requestClose">
            <X :size="20" aria-hidden="true" />
          </button>
        </header>
        <div class="bm-body"><slot /></div>
        <footer v-if="$slots.footer" class="bm-footer"><slot name="footer" /></footer>
      </div>
    </div>
  </Teleport>
</template>

<script>
// Pila compartida de modales abiertos (apilado y Escape solo en el superior)
const stack = []
let uid = 0
let savedOverflow = ''
</script>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps({
  title: { type: String, default: '' },
  size: { type: String, default: 'md', validator: v => ['sm', 'md', 'lg'].includes(v) },
  busy: { type: Boolean, default: false }
})
const emit = defineEmits(['close'])

const id = ++uid
const titleId = `bm-title-${id}`
const dialogEl = ref(null)
const zIndex = ref(2000)
let previous = null

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

function requestClose() {
  if (!props.busy) emit('close')
}
function onBackdrop() {
  requestClose()
}
function onKeydown(e) {
  if (stack[stack.length - 1] !== id) return
  if (e.key === 'Escape') {
    e.stopPropagation()
    requestClose()
    return
  }
  if (e.key !== 'Tab' || !dialogEl.value) return
  const items = [...dialogEl.value.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null || el === document.activeElement)
  if (!items.length) {
    e.preventDefault()
    dialogEl.value.focus()
    return
  }
  const first = items[0]
  const last = items[items.length - 1]
  if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogEl.value)) {
    e.preventDefault(); last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault(); first.focus()
  } else if (!dialogEl.value.contains(document.activeElement)) {
    e.preventDefault(); first.focus()
  }
}

onMounted(() => {
  previous = document.activeElement
  if (!stack.length) {
    savedOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  stack.push(id)
  zIndex.value = 2000 + stack.length * 10
  document.addEventListener('keydown', onKeydown, true)
  const target = dialogEl.value?.querySelector('[autofocus]') || dialogEl.value
  target?.focus()
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true)
  const i = stack.indexOf(id)
  if (i !== -1) stack.splice(i, 1)
  if (!stack.length) document.body.style.overflow = savedOverflow
  if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus()
})
</script>

<style>
.bm-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(20, 33, 61, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  overflow-y: auto;
}
.bm-dialog {
  background: var(--c-surface);
  color: var(--c-ink);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  width: 100%;
  max-height: calc(100vh - 2rem);
  display: flex;
  flex-direction: column;
  outline: none;
}
.bm-sm { max-width: 400px; }
.bm-md { max-width: 560px; }
.bm-lg { max-width: 820px; }
.bm-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.25rem 1.25rem 0.75rem;
}
.bm-title { font-size: 1.25rem; margin: 0; }
.bm-close {
  flex: none;
  width: 44px;
  height: 44px;
  margin: -0.5rem -0.5rem 0 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--c-ink-2);
}
.bm-close:hover:not(:disabled) { background: var(--c-accent-soft); color: var(--c-ink); }
.bm-close:disabled { opacity: 0.5; cursor: not-allowed; }
.bm-body { padding: 0.5rem 1.25rem 1.25rem; overflow-y: auto; }
.bm-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1.25rem 1.25rem;
  border-top: 1px solid var(--c-border);
}
</style>
