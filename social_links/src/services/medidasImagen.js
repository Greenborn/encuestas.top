// Medidas reales de una portada, leídas del encabezado del JPEG publicado: las variantes -og
// no tienen tamaño fijo y este servicio no accede al disco del backend.

// Devuelve { ancho, alto } del primer marcador SOF, o null si no es un JPEG legible
export function medidasJpeg(datos) {
  if (datos.length < 4 || datos.readUInt16BE(0) !== 0xffd8) return null;
  let i = 2;
  while (i + 9 <= datos.length && datos[i] === 0xff) {
    const marcador = datos[i + 1];
    if (marcador === 0xff) { i += 1; continue; } // relleno
    // SOF0 a SOF15, salvo DHT (C4), JPG (C8) y DAC (CC)
    if (marcador >= 0xc0 && marcador <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcador)) {
      const alto = datos.readUInt16BE(i + 5);
      const ancho = datos.readUInt16BE(i + 7);
      return ancho && alto ? { ancho, alto } : null;
    }
    i += 2 + datos.readUInt16BE(i + 2);
  }
  return null;
}

// El nombre del archivo cambia con cada subida: las medidas de una URL no cambian nunca
const cache = new Map();
const MAX_CACHE = 1000;

// Ante cualquier falla devuelve null (y no la recuerda, para reintentar en el próximo pedido)
export async function medidasImagen(url) {
  if (cache.has(url)) return cache.get(url);
  try {
    const respuesta = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!respuesta.ok) return null;
    const medidas = medidasJpeg(Buffer.from(await respuesta.arrayBuffer()));
    if (medidas) {
      if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
      cache.set(url, medidas);
    }
    return medidas;
  } catch (error) {
    console.error('No se pudieron leer las medidas de la portada:', error.message);
    return null;
  }
}
