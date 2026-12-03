import { ref, computed, watch, onScopeDispose } from 'vue'
import encuestasService from '@/services/encuestasService'
import { useDebouncedRef } from '@/composables/useDebounce'

/**
 * Carga de encuestas con búsqueda diferida y paginación.
 * Descarta respuestas viejas y evita peticiones dobles.
 */
const memoria = {} // búsqueda y página de cada listado, para volver a donde se estaba

export function useEncuestas({ limit = 10, mias = false, recordar = null } = {}) {
  const previo = (recordar && memoria[recordar]) || { search: '', page: 1 }
  const encuestas = ref([])
  const loading = ref(true)
  const error = ref(null)
  const searchInput = ref(previo.search)
  const search = useDebouncedRef(searchInput, 350)
  const page = ref(previo.page)
  const totalPages = ref(1)
  const totalItems = ref(0)

  let seq = 0
  let disposed = false
  onScopeDispose(() => {
    disposed = true
    if (recordar) memoria[recordar] = { search: searchInput.value, page: page.value }
  })

  const cargar = async () => {
    const id = ++seq
    loading.value = true
    error.value = null
    try {
      const term = search.value.trim()
      const data = await encuestasService.getEncuestas({
        page: page.value,
        limit,
        search: term || undefined,
        mias
      })
      if (id !== seq || disposed) return
      encuestas.value = data.data.encuestas || []
      totalPages.value = data.data.pagination?.pages || 1
      totalItems.value = data.data.pagination?.total || 0
      // La página recordada puede haber dejado de existir
      if (page.value > totalPages.value) page.value = totalPages.value
    } catch (err) {
      if (id !== seq || disposed) return
      error.value = 'No pudimos cargar las encuestas. Probá de nuevo en unos instantes.'
      console.error('Error cargando encuestas:', err)
    } finally {
      if (id === seq) loading.value = false
    }
  }

  // Un cambio de búsqueda vuelve a la página 1; si la página ya era 1, recarga acá.
  watch(search, () => {
    if (page.value !== 1) page.value = 1
    else cargar()
  })
  watch(page, cargar)
  cargar()

  const buscando = computed(() => searchInput.value.trim() !== search.value.trim())
  const hayBusqueda = computed(() => search.value.trim() !== '')

  return {
    encuestas, loading, error, searchInput, page, totalPages, totalItems,
    buscando, hayBusqueda, cargar
  }
}
