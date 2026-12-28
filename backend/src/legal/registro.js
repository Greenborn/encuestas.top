// Registro legal: quién publicó, denunció o moderó qué, cuándo y desde dónde.
// Solo se agregan filas y cada una encadena el hash de la anterior, así se detecta una alteración.
// Los votos no van en este registro: su IP se guarda en voto_encuesta.ip y se borra con la encuesta.
const crypto = require('crypto');
const db = require('../database/connection');

const calcularHash = (anterior, fila) => crypto.createHash('sha256')
  .update(JSON.stringify([anterior, fila.fecha, fila.evento, fila.id_encuesta, fila.id_comentario, fila.id_usuario, fila.datos]))
  .digest('hex');

// Datos de conexión de la petición. x-real-port lo pone el proxy (útil con CGNAT); ver deploy/MODERACION.
function origen(req) {
  if (!req) return { origen: 'consola' };
  return {
    ip: req.ip || null,
    puerto: req.headers['x-real-port'] || null,
    agente: String(req.headers['user-agent'] || '').slice(0, 500),
    unique_id: typeof req.query?.unique_id === 'string' ? req.query.unique_id.slice(0, 100) : null
  };
}

/**
 * Anota un evento. Pasar `trx` para que quede en la misma transacción que el cambio: si no se puede
 * registrar, la publicación no se hace.
 */
async function registrar(evento, { req, trx, id_encuesta = null, id_comentario = null, id_usuario, ...datos } = {}) {
  const escribir = async (t) => {
    const ancla = await t('registro_ancla').where({ id: 1 }).forUpdate().first();
    const fila = {
      fecha: new Date().toISOString(),
      evento,
      id_encuesta: id_encuesta === null ? null : Number(id_encuesta),
      id_comentario: id_comentario === null ? null : Number(id_comentario),
      id_usuario: id_usuario !== undefined ? id_usuario : (req?.user ? String(req.user.id) : null),
      datos: JSON.stringify({
        ...datos,
        ...(req?.user ? { email: req.user.email || null, nombre: req.user.name || null } : {}),
        conexion: origen(req)
      })
    };
    const hash = calcularHash(ancla.hash, fila);
    await t('registro_legal').insert({ ...fila, hash_anterior: ancla.hash, hash });
    await t('registro_ancla').where({ id: 1 }).update({ hash });
  };
  return trx ? escribir(trx) : db.transaction(escribir);
}

// Para hechos ya consumados (p. ej. tras crear una encuesta): el fallo no se oculta, pero no rompe la respuesta
function registrarSinFallar(evento, opciones) {
  return registrar(evento, opciones).catch((e) => console.error(`No se pudo anotar "${evento}" en el registro legal:`, e.message));
}

// Recorre toda la cadena. La primera fila existente define el punto de partida (puede haber purgas).
async function verificarCadena() {
  let ultimoId = 0;
  let anterior = null;
  let total = 0;
  for (;;) {
    const filas = await db('registro_legal').where('id', '>', ultimoId).orderBy('id').limit(1000);
    if (!filas.length) break;
    for (const f of filas) {
      if ((anterior !== null && f.hash_anterior !== anterior) || calcularHash(f.hash_anterior, f) !== f.hash) {
        return { ok: false, total, fallaEn: f.id };
      }
      anterior = f.hash;
      ultimoId = f.id;
      total++;
    }
  }
  const ancla = await db('registro_ancla').where({ id: 1 }).first();
  if (anterior !== null && ancla.hash !== anterior) return { ok: false, total, fallaEn: 'final (faltan filas)' };
  return { ok: true, total };
}

module.exports = { registrar, registrarSinFallar, verificarCadena };
