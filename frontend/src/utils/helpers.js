/**
 * Formatea una fecha a formato legible
 */
export function formatDate(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  return date.toLocaleDateString('es-AR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

/**
 * Valida si una fecha está vencida
 */
export function isExpired(dateString) {
  if (!dateString) return false
  return new Date(dateString) < new Date()
}

/**
 * Copia texto al portapapeles
 */
export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch (err) {
    console.error('Error al copiar al portapapeles:', err)
    return false
  }
}

/**
 * Valida un código de color hexadecimal
 */
export function isValidHexColor(color) {
  return /^#[0-9A-F]{6}$/i.test(color)
}

/**
 * Genera un color aleatorio
 */
export function randomColor() {
  const colors = [
    '#74ACDF', // Azul celeste bandera
    '#0057B7', // Azul oscuro bandera
    '#FF6B6B', // Rojo coral
    '#4ECDC4', // Verde azulado
    '#FFE66D', // Amarillo
    '#A8E6CF', // Verde menta
    '#FF8B94', // Rosa salmón
    '#C7CEEA', // Lila
  ]
  return colors[Math.floor(Math.random() * colors.length)]
}

/**
 * Fecha corta, ej. "5 dic 2026"
 */
export function formatDateShort(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  if (isNaN(date)) return ''
  return date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * "1 voto" / "N votos"
 */
export function formatVotos(n) {
  const v = Number(n) || 0
  return `${v.toLocaleString('es-AR')} ${v === 1 ? 'voto' : 'votos'}`
}

/**
 * Porcentaje con coma decimal y sin decimales innecesarios (máx. 1)
 */
export function formatPercent(n) {
  const v = Math.round((Number(n) || 0) * 10) / 10
  return `${v.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`
}

/**
 * "Cierra el 5 dic 2026" / "Cerró el 5 dic 2026"
 */
export function textoCierre(fecha) {
  if (!fecha) return ''
  const f = formatDateShort(fecha)
  if (!f) return ''
  return `${isExpired(fecha) ? 'Cerró' : 'Cierra'} el ${f}`
}

/**
 * Acepta resultados como string JSON u objeto; devuelve objeto ({} si es inválido)
 */
export function parseResultados(raw) {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw)
      return p && typeof p === 'object' ? p : {}
    } catch {
      return {}
    }
  }
  return typeof raw === 'object' ? raw : {}
}

/**
 * Colores de opción, bien distinguibles entre sí
 */
export const OPTION_COLORS = [
  '#1F4FA3', '#E07A1F', '#2E9E6B', '#C93C5B',
  '#7A4FB8', '#74ACDF', '#B8932B', '#4A5568',
  '#157F8C', '#D977B5'
]

/**
 * Primer color de OPTION_COLORS que no está en `usados`
 */
export function nextColor(usados = []) {
  const set = new Set(usados.map(c => String(c).toLowerCase()))
  const libre = OPTION_COLORS.find(c => !set.has(c.toLowerCase()))
  return libre || OPTION_COLORS[usados.length % OPTION_COLORS.length]
}

// Modo de la encuesta: ausente o 'google' => pide cuenta; cualquier otro valor se trata como sin cuenta
export function esModoGoogle(modo) {
  return !modo || modo === 'google'
}

export const esModoInvitacion = (modo) => modo === 'invitacion'

const URL_SOCIAL = import.meta.env.VITE_SOCIAL_URL || 'https://social.encuesta.top'

// Enlace para compartir: pasa por social_links, que sirve los metatags de la encuesta
export const enlaceEncuesta = (idEncuesta) => `${URL_SOCIAL}/encuesta/${idEncuesta}`

export const enlaceInvitacion = (idEncuesta, codigo) =>
  `${enlaceEncuesta(idEncuesta)}#invitacion=${codigo}`

export const TEXTO_ANON_VOTAR = 'Guardamos un identificador en tu navegador para contar un voto por navegador. No pedimos tu nombre ni tu correo.'
export const TEXTO_ANON_RESULTADOS = 'Encuesta sin cuenta: los resultados son orientativos.'
