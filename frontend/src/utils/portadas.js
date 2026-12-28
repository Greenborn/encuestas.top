import apiClient from '@/config/axios'

export const TIPOS_PORTADA = 'image/jpeg,image/png,image/webp,image/gif'
const MAX_ARCHIVO = 30 * 1024 * 1024

/** URL de una variante de la portada: full, og, card o mini */
export const urlPortada = (nombre, variante = 'card') =>
  `${apiClient.defaults.baseURL.replace(/\/$/, '')}/portadas/${nombre}-${variante}.jpg`

export const errorArchivoPortada = (archivo) => {
  if (!TIPOS_PORTADA.split(',').includes(archivo.type)) return 'Elegí una imagen JPG, PNG, WebP o GIF.'
  if (archivo.size > MAX_ARCHIVO) return 'La imagen no puede pesar más de 30 MB.'
  return ''
}

/** Proporción (ancho / alto) con la que se muestra la portada en todas las vistas */
export const RELACION_PORTADA = 3

/** Recorte guardado ({x,y,ancho,alto} de 0 a 1), o null para centrar */
export function leerRecorte(valor) {
  try {
    const r = typeof valor === 'string' ? JSON.parse(valor) : valor
    return r && r.ancho > 0 && r.alto > 0 ? r : null
  } catch {
    return null
  }
}

/** CSS que muestra solo la zona elegida, a cualquier ancho (el contenedor tiene la misma proporción) */
export function estiloRecorte(recorte) {
  const r = leerRecorte(recorte)
  if (!r) return null
  return {
    position: 'absolute',
    maxWidth: 'none',
    objectFit: 'fill',
    width: `${100 / r.ancho}%`,
    height: `${100 / r.alto}%`,
    left: `${(-r.x * 100) / r.ancho}%`,
    top: `${(-r.y * 100) / r.alto}%`
  }
}

/**
 * Achica la imagen a Full HD antes de subirla, para que viaje liviana.
 * El servidor vuelve a validar y redimensionar; si el navegador no puede, se envía el original.
 */
export async function reducirImagen(archivo) {
  try {
    const bitmap = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
    const escala = Math.min(1, 1920 / bitmap.width, 1080 / bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * escala))
    canvas.height = Math.max(1, Math.round(bitmap.height * escala))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff' // el JPEG no tiene transparencia
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9))
    return blob || archivo
  } catch {
    return archivo
  }
}
