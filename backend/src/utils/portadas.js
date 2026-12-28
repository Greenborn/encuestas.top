// Imágenes de portada: validación, redimensionado y archivos en disco.
// Por cada portada se guardan cuatro JPEG: <nombre>-<variante>.jpg
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');

const VARIANTES = {
  full: { width: 1920, height: 1080 }, // máximo Full HD
  og: { width: 1200, height: 630 },    // redes sociales (Open Graph)
  card: { width: 640, height: 360 },
  mini: { width: 320, height: 180 }
};
const FORMATOS = ['jpeg', 'png', 'webp', 'gif'];

const directorio = () => process.env.PORTADAS_DIR || path.resolve(__dirname, '..', '..', 'public', 'portadas');
const archivo = (nombre, variante) => path.join(directorio(), `${nombre}-${variante}.jpg`);

class ImagenInvalida extends Error {}

/**
 * Procesa la imagen recibida y devuelve el nombre base de los archivos generados.
 * Nunca amplía ni recorta: cada variante entra en su caja conservando la proporción.
 * La salida no conserva metadatos (EXIF, ubicación); la orientación EXIF se aplica antes.
 */
async function guardarPortada(buffer) {
  const opciones = { limitInputPixels: 50e6 };
  try {
    const { format } = await sharp(buffer, opciones).metadata();
    if (!FORMATOS.includes(format)) throw new ImagenInvalida();
  } catch {
    throw new ImagenInvalida('El archivo no es una imagen JPG, PNG, WebP o GIF válida');
  }

  const nombre = crypto.randomBytes(16).toString('hex');
  await fs.mkdir(directorio(), { recursive: true });
  try {
    for (const [variante, caja] of Object.entries(VARIANTES)) {
      await sharp(buffer, opciones)
        .rotate()
        .resize({ ...caja, fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 82, mozjpeg: true })
        .toFile(archivo(nombre, variante));
    }
  } catch (error) {
    await borrarPortada(nombre);
    // Cabecera válida pero datos truncados o demasiados píxeles
    if (/Input (buffer|image)|pixel limit|premature|corrupt/i.test(error.message)) {
      throw new ImagenInvalida('No pudimos leer la imagen: puede estar dañada o ser demasiado grande');
    }
    throw error;
  }
  return nombre;
}

// Retirada por moderación: los archivos pasan a una subcarpeta que no se sirve, sin borrarlos
const DIR_RETIRADAS = '.retiradas';
async function moverPortada(nombre, ocultar) {
  if (!/^[0-9a-f]{32}$/.test(nombre || '')) return;
  const retiradas = path.join(directorio(), DIR_RETIRADAS);
  await fs.mkdir(retiradas, { recursive: true });
  await Promise.all(Object.keys(VARIANTES).map((v) => {
    const publico = archivo(nombre, v);
    const oculto = path.join(retiradas, path.basename(publico));
    return fs.rename(ocultar ? publico : oculto, ocultar ? oculto : publico)
      .catch((e) => { if (e.code !== 'ENOENT') throw e; });
  }));
}
const ocultarPortada = (nombre) => moverPortada(nombre, true);
const restaurarPortada = (nombre) => moverPortada(nombre, false);

async function borrarPortada(nombre) {
  if (!/^[0-9a-f]{32}$/.test(nombre || '')) return;
  await Promise.all(Object.keys(VARIANTES).map((v) =>
    fs.rm(archivo(nombre, v), { force: true }).catch((e) => console.error('No se pudo borrar la portada:', e.message))
  ));
}

module.exports = { VARIANTES, ImagenInvalida, directorio, guardarPortada, borrarPortada, ocultarPortada, restaurarPortada };
