import { ref, watch, onScopeDispose } from 'vue'

/**
 * Devuelve una ref que replica `source` tras `delay` ms sin cambios.
 */
export function useDebouncedRef(source, delay = 350) {
  const debounced = ref(source.value)
  let timer = null
  watch(source, (v) => {
    clearTimeout(timer)
    timer = setTimeout(() => { debounced.value = v }, delay)
  })
  onScopeDispose(() => clearTimeout(timer))
  return debounced
}
