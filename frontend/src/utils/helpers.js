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
  if (libre) return libre
  let n = usados.length
  while (set.has(colorGenerado(n).toLowerCase()) && n < usados.length + 100) n++
  return colorGenerado(n)
}

// Más opciones que la paleta: tonos separados por el ángulo áureo, alternando luminosidad.
// Misma lógica que backend/src/utils/colores.js.
function colorGenerado(n) {
  const h = (n * 137.508) % 360
  const l = [0.42, 0.56, 0.32][n % 3]
  const a = 0.6 * Math.min(l, 1 - l)
  const canal = (k) => {
    const x = (k + h / 30) % 12
    return Math.round(255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1)))).toString(16).padStart(2, '0')
  }
  return `#${canal(0)}${canal(8)}${canal(4)}`.toUpperCase()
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
export const TEXTO_INVITACION_VOTAR = 'Tu voto queda asociado en el servidor al código de tu invitación. Quien creó la encuesta ve si el enlace se usó.'
export const TEXTO_ANON_RESULTADOS = 'Encuesta sin cuenta: los resultados son orientativos.'
