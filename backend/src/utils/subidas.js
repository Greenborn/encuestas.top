// Subidas por fragmentos. Sin estado en memoria: el archivo parcial lleva en el nombre la encuesta,
// el id de subida y el tamaño total; lo recibido es su tamaño en disco.
const crypto = require('crypto');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const MAX_TOTAL = 12 * 1024 * 1024;
const MAX_FRAGMENTO = 512 * 1024;
const VENCE_MS = 60 * 60 * 1000;

// Cuánto se revisa en segundo plano: una subida abandonada dura como mucho VENCE_MS + LIMPIEZA_MS
const LIMPIEZA_MS = 10 * 60 * 1000;

// Fuera de la carpeta publicada: no depende de PORTADAS_DIR
const directorio = () => path.join(os.tmpdir(), 'encuestas-subidas');
// Antes, con PORTADAS_DIR definida, quedaban dentro de ella: ahí todavía puede haber parciales
const directorioViejo = () => process.env.PORTADAS_DIR && path.join(process.env.PORTADAS_DIR, 'encuestas-subidas');

// Borra las subidas abandonadas: VENCE_MS sin recibir fragmentos (cada escritura renueva mtime)
async function limpiar() {
  for (const dir of new Set([directorio(), directorioViejo()].filter(Boolean))) {
    try {
      const nombres = await fs.readdir(dir).catch((e) => { if (e.code === 'ENOENT') return []; throw e; });
      for (const nombre of nombres) {
        if (!/\.part(\.proc)?$/.test(nombre)) continue;
        const ruta = path.join(dir, nombre);
        const info = await fs.stat(ruta).catch(() => null);
        if (info && Date.now() - info.mtimeMs > VENCE_MS) await fs.rm(ruta, { force: true });
      }
    } catch (error) {
      console.error('No se pudieron limpiar las subidas abandonadas:', error.message);
    }
  }
}

// Limpia al arrancar y periódicamente. El temporizador no impide que el proceso termine.
function programarLimpieza(cadaMs = LIMPIEZA_MS) {
  limpiar();
  return setInterval(limpiar, cadaMs).unref();
}

async function iniciar(id_encuesta, total) {
  await fs.mkdir(directorio(), { recursive: true, mode: 0o700 });
  await limpiar();
  const id = crypto.randomBytes(16).toString('hex');
  await fs.writeFile(path.join(directorio(), `${id_encuesta}-${id}-${total}.part`), '', { mode: 0o600 });
  return id;
}

async function buscar(id_encuesta, id) {
  if (!/^[0-9a-f]{32}$/.test(id)) return null;
  const prefijo = `${id_encuesta}-${id}-`;
  const nombres = await fs.readdir(directorio()).catch(() => []);
  const nombre = nombres.find((n) => n.startsWith(prefijo) && n.endsWith('.part'));
  if (!nombre) return null;
  const ruta = path.join(directorio(), nombre);
  const info = await fs.stat(ruta).catch(() => null);
  return info && { ruta, total: Number(nombre.slice(prefijo.length, -'.part'.length)), recibido: info.size };
}

// Escribe en la posición indicada: repetir un fragmento no duplica datos
async function escribir(ruta, datos, posicion) {
  const archivo = await fs.open(ruta, 'r+');
  try {
    await archivo.write(datos, 0, datos.length, posicion);
  } finally {
    await archivo.close();
  }
}

// Toma el archivo completo para procesarlo; solo un pedido lo consigue
async function tomar(ruta) {
  const tomado = `${ruta}.proc`;
  try {
    await fs.rename(ruta, tomado);
  } catch {
    return null;
  }
  try {
    return await fs.readFile(tomado);
  } finally {
    await fs.rm(tomado, { force: true });
  }
}

module.exports = { MAX_TOTAL, MAX_FRAGMENTO, VENCE_MS, directorio, iniciar, buscar, escribir, tomar, limpiar, programarLimpieza };
