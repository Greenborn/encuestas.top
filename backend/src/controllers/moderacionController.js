const net = require('net');
const db = require('../database/connection');
const { claveIp } = require('../middleware/anonLimiters');
const paginacion = require('../utils/paginacion');
const { registrar, verificarCadena } = require('../legal/registro');
const { ocultarPortada, restaurarPortada } = require('../utils/portadas');

const error = (res, status, codigo, message) => res.status(status).json({ success: false, message, error: codigo });
const seguro = (fn) => (req, res, next) => fn(req, res).catch(next);
const motivoDe = (req) => (typeof req.body?.motivo === 'string' ? req.body.motivo.trim().slice(0, 500) : '');
const sinMotivo = (res) => error(res, 400, 'REASON_REQUIRED', 'Indicá el motivo (queda en el registro)');

async function responderPagina(req, res, consulta) {
  const { page, limit, offset } = paginacion({ limit: 20, ...req.query });
  const total = Number((await consulta.clone().clearSelect().clearOrder().count('* as n').first()).n);
  const filas = await consulta.limit(limit).offset(offset);
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: { filas, total, page, pages: Math.ceil(total / limit) } });
}

const denuncias = seguro(async (req, res) => {
  const estado = ['pendiente', 'aceptada', 'rechazada'].includes(req.query.estado) ? req.query.estado : 'pendiente';
  await responderPagina(req, res, db('denuncia as d')
    .leftJoin('encuesta as e', 'e.id_encuesta', 'd.id_encuesta')
    .leftJoin('comentario as c', 'c.id', 'd.id_comentario')
    .leftJoin('usuario as u', 'u.id_usuario', 'c.id_usuario')
    .select('d.*', 'e.titulo', 'e.descripcion', 'e.retirada', 'e.codigo', 'c.texto as comentario_texto',
      'c.autor_nombre', 'c.autor_email', 'c.estado as comentario_estado', 'u.apodo as autor_apodo')
    .where('d.estado', estado)
    // Las más antiguas primero: corren plazos
    .orderBy('d.id', 'asc'));
});

const comentarios = seguro(async (req, res) => {
  await responderPagina(req, res, db('comentario as c')
    .leftJoin('sancion as s', 's.id_usuario', 'c.id_usuario')
    .leftJoin('usuario as u', 'u.id_usuario', 'c.id_usuario')
    .select('c.*', 'u.apodo as autor_apodo', db.raw('s.id_usuario IS NOT NULL as autor_suspendido'))
    .orderBy('c.id', 'desc'));
});

const retiradas = seguro(async (req, res) => {
  await responderPagina(req, res, db('encuesta')
    .select('id_encuesta', 'titulo', 'descripcion', 'retirada_motivo')
    .where('retirada', true).orderBy('id_encuesta', 'desc'));
});

// PUT /api/moderacion/comentarios/:id { visible, motivo }
const moderarComentario = seguro(async (req, res) => {
  const motivo = motivoDe(req);
  if (!motivo) return sinMotivo(res);
  const comentario = await db('comentario').where({ id: req.params.id }).first();
  if (!comentario) return error(res, 404, 'COMMENT_NOT_FOUND', 'Comentario no encontrado');
  if (comentario.estado === 'eliminado') return error(res, 409, 'COMMENT_DELETED', 'Su autor ya lo eliminó');
  const visible = req.body.visible === true;
  await db.transaction(async (trx) => {
    await trx('comentario').where({ id: comentario.id }).update({ estado: visible ? 'visible' : 'oculto', motivo: visible ? null : motivo });
    await registrar(visible ? 'comentario_restaurado' : 'comentario_ocultado', {
      req, trx, id_encuesta: comentario.id_encuesta, id_comentario: comentario.id,
      motivo, texto: comentario.texto, autor: comentario.id_usuario
    });
  });
  res.json({ success: true });
});

// PUT /api/moderacion/encuestas/:id { retirada, motivo }. No borra nada: conserva la prueba.
const moderarEncuesta = seguro(async (req, res) => {
  const motivo = motivoDe(req);
  if (!motivo) return sinMotivo(res);
  const encuesta = await db('encuesta').where({ id_encuesta: req.params.id }).first();
  if (!encuesta) return error(res, 404, 'POLL_NOT_FOUND', 'Encuesta no encontrada');
  const retirada = req.body.retirada === true;
  await db.transaction(async (trx) => {
    await trx('encuesta').where({ id_encuesta: encuesta.id_encuesta })
      .update({ retirada, retirada_motivo: retirada ? motivo : null });
    await registrar(retirada ? 'encuesta_retirada' : 'encuesta_restaurada', {
      req, trx, id_encuesta: encuesta.id_encuesta, motivo,
      titulo: encuesta.titulo, descripcion: encuesta.descripcion, portada: encuesta.portada
    });
  });
  // La imagen se sirve por su nombre: hay que sacarla de la carpeta pública
  if (encuesta.portada) await (retirada ? ocultarPortada : restaurarPortada)(encuesta.portada);
  res.json({ success: true });
});

// PUT /api/moderacion/comentarios/:id/autor { suspendido, motivo }
const moderarAutor = seguro(async (req, res) => {
  const motivo = motivoDe(req);
  if (!motivo) return sinMotivo(res);
  const comentario = await db('comentario').where({ id: req.params.id }).first();
  if (!comentario) return error(res, 404, 'COMMENT_NOT_FOUND', 'Comentario no encontrado');
  const suspendido = req.body.suspendido === true;
  await db.transaction(async (trx) => {
    if (suspendido) await trx('sancion').insert({ id_usuario: comentario.id_usuario, motivo }).onConflict('id_usuario').merge({ motivo });
    else await trx('sancion').where({ id_usuario: comentario.id_usuario }).del();
    await registrar(suspendido ? 'autor_suspendido' : 'autor_rehabilitado', {
      req, trx, motivo, autor: comentario.id_usuario, autor_email: comentario.autor_email
    });
  });
  res.json({ success: true });
});

// PUT /api/moderacion/denuncias/:id { estado, motivo }. El retiro del contenido es una acción aparte.
const resolverDenuncia = seguro(async (req, res) => {
  const motivo = motivoDe(req);
  if (!motivo) return sinMotivo(res);
  const { estado } = req.body;
  if (!['aceptada', 'rechazada'].includes(estado)) return error(res, 400, 'INVALID_STATE', 'Resolución inválida');
  const denuncia = await db('denuncia').where({ id: req.params.id }).first();
  if (!denuncia) return error(res, 404, 'REPORT_NOT_FOUND', 'Denuncia no encontrada');
  await db.transaction(async (trx) => {
    await trx('denuncia').where({ id: denuncia.id }).update({ estado, resolucion: motivo, fecha_resolucion: new Date() });
    await registrar('denuncia_resuelta', {
      req, trx, id_encuesta: denuncia.id_encuesta, id_comentario: denuncia.id_comentario,
      id_denuncia: denuncia.id, estado, motivo
    });
  });
  res.json({ success: true });
});

const ips = seguro(async (req, res) => {
  await responderPagina(req, res, db('ip_bloqueada').select('*').orderBy('id', 'desc'));
});

// POST /api/moderacion/ips { ip, motivo }
const bloquearIp = seguro(async (req, res) => {
  const motivo = motivoDe(req);
  if (!motivo) return sinMotivo(res);
  const ip = typeof req.body.ip === 'string' ? req.body.ip.trim() : '';
  if (!net.isIP(ip)) return error(res, 400, 'INVALID_IP', 'Esa no es una dirección IP válida');
  const clave = claveIp(ip);
  // Bloquear la propia máquina dejaría a todos afuera si el proxy no reenvía la IP real
  if (clave === '127.0.0.1' || clave === 'v6/64:0:0:0:0') return error(res, 400, 'INVALID_IP', 'No se puede bloquear la IP del propio servidor');
  await db.transaction(async (trx) => {
    await trx('ip_bloqueada').insert({ clave, ip, motivo }).onConflict('clave').merge({ ip, motivo });
    await registrar('ip_bloqueada', { req, trx, ip_afectada: ip, motivo });
  });
  res.status(201).json({ success: true });
});

// DELETE /api/moderacion/ips/:id { motivo }
const desbloquearIp = seguro(async (req, res) => {
  const motivo = motivoDe(req);
  if (!motivo) return sinMotivo(res);
  const fila = await db('ip_bloqueada').where({ id: req.params.id }).first();
  if (!fila) return error(res, 404, 'NOT_FOUND', 'Esa IP no está bloqueada');
  await db.transaction(async (trx) => {
    await trx('ip_bloqueada').where({ id: fila.id }).del();
    await registrar('ip_desbloqueada', { req, trx, ip_afectada: fila.ip, motivo });
  });
  res.json({ success: true });
});

const integridad = seguro(async (req, res) => {
  res.json({ success: true, data: await verificarCadena() });
});

module.exports = { denuncias, comentarios, retiradas, moderarComentario, moderarEncuesta, moderarAutor, resolverDenuncia, integridad, ips, bloquearIp, desbloquearIp };
