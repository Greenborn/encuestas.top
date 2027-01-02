
import express from 'express';
import { getEncuestaById } from '../services/encuestaService.js';
import { medidasImagen } from '../services/medidasImagen.js';

const BASE_URL = process.env.SERVICE_BASE_URL || '';

const router = express.Router();

const IMAGEN_POR_DEFECTO = 'https://encuesta.top/icon-encuesta.png';
const MEDIDAS_POR_DEFECTO = { ancho: 719, alto: 717 };
const PORTADAS_BASE_URL = process.env.PORTADAS_BASE_URL || 'https://api.encuesta.top/api/portadas';

// URL de la portada (variante para redes), o el ícono del sitio si no tiene
export function imagenEncuesta(portada) {
  return /^[0-9a-f]{32}$/.test(portada || '') ? `${PORTADAS_BASE_URL}/${portada}-og.jpg` : IMAGEN_POR_DEFECTO;
}

// Escapa un valor para interpolarlo en texto o atributos HTML
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Serializa un valor como literal JS seguro dentro de <script>
export function jsString(value) {
  return JSON.stringify(String(value))
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const DESCRIPCION_POR_DEFECTO = 'Votá en esta encuesta y mirá los resultados en Encuesta.top';

export function renderEncuestaHtml(encuesta, url, redirectUrl, medidasPortada = null) {
  const titulo = escapeHtml(encuesta.titulo);
  const descripcion = escapeHtml(encuesta.descripcion?.trim() || DESCRIPCION_POR_DEFECTO);
  const urlE = escapeHtml(url);
  const redirE = escapeHtml(redirectUrl);
  const imagen = imagenEncuesta(encuesta.portada);
  const imagenE = escapeHtml(imagen);
  const tarjeta = imagen === IMAGEN_POR_DEFECTO ? 'summary' : 'summary_large_image';
  // Con las medidas, Facebook muestra la imagen ya en la primera vez que se comparte el enlace.
  // Si no se conocen se omiten: mejor eso que declarar valores falsos.
  const medidas = imagen === IMAGEN_POR_DEFECTO ? MEDIDAS_POR_DEFECTO : medidasPortada;
  const medidasTags = medidas ? `
  <meta property="og:image:width" content="${Number(medidas.ancho)}" />
  <meta property="og:image:height" content="${Number(medidas.alto)}" />` : '';
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${titulo}</title>
  <link rel="icon" type="image/png" href="https://encuesta.top/icon-encuesta.png">
  <meta property="og:title" content="${titulo}" />
  <meta property="og:description" content="${descripcion}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${urlE}" />
  <meta property="og:image" content="${imagenE}" />${medidasTags}
  <meta property="og:site_name" content="Encuesta.top" />
  <meta property="fb:app_id" content="29152467447787085" />
  <meta property="og:locale" content="es_AR" />
  <meta name="twitter:card" content="${tarjeta}" />
  <meta name="twitter:title" content="${titulo}" />
  <meta name="twitter:description" content="${descripcion}" />
  <meta name="twitter:image" content="${imagenE}" />
  <meta name="twitter:url" content="${urlE}" />
  <meta name="description" content="${descripcion}" />
  <meta name="keywords" content="encuesta, votación, resultados, preguntas" />
  <meta itemprop="name" content="${titulo}" />
  <meta itemprop="description" content="${descripcion}" />
  <meta itemprop="image" content="${imagenE}" />
  <meta name="robots" content="${encuesta.privada ? 'noindex, nofollow' : 'index, follow'}" />
  <meta name="referrer" content="no-referrer" />
  <noscript><meta http-equiv="refresh" content="0; url=${redirE}" /></noscript>
</head>
<body>
  <script>
    // El código de invitación viaja tras el #: no llega al servidor ni a sus logs
    var m = /^#invitacion=([0-9a-f]{32})$/.exec(window.location.hash);
    window.location.replace(${jsString(redirectUrl)} + (m ? '?invitacion=' + m[1] : ''));
  </script>
  <noscript>
    Si no eres redirigido automáticamente, <a href="${redirE}">haz clic aquí</a>.
  </noscript>
</body>
</html>`;
}

router.get('/:id_encuesta', async (req, res) => {
  const { id_encuesta } = req.params;
  if (!/^([1-9]\d{0,14}|[0-9a-f]{32})$/.test(id_encuesta)) {
    return res.status(404).send('Encuesta no encontrada');
  }
  try {
    const encuesta = await getEncuestaById(id_encuesta);
    if (!encuesta || encuesta.retirada) {
      return res.status(404).send('Encuesta no encontrada');
    }
    // Renderizar HTML con metatags y redirección SEO friendly
    const redirectUrl = `${process.env.REDIRECT_BASE_URL || 'https://encuesta.top'}/#/encuestas/${encuesta.codigo || encuesta.id_encuesta}`;
    const imagen = imagenEncuesta(encuesta.portada);
    const medidas = imagen === IMAGEN_POR_DEFECTO ? null : await medidasImagen(imagen);
    // og:url sin parámetros que pueda agregar quien comparte
    res.send(renderEncuestaHtml(encuesta, `${BASE_URL}/encuesta/${encuesta.codigo || encuesta.id_encuesta}`, redirectUrl, medidas));
  } catch (err) {
    res.status(500).send('Error interno del servidor');
  }
});

export default router;
