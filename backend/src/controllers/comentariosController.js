const db = require('../database/connection');
const { esDuenio, autorizarEscritura } = require('../auth/propiedad');
const { esAdmin } = require('../auth/admin');
const { registrar } = require('../legal/registro');
const { VERSION_REGLAMENTO, CATEGORIAS_DENUNCIA, MAX_COMENTARIO } = require('../legal/reglamento');
const eventosSgi = require('../utils/eventosSgi');
const { votanteInvitado, cuentaUsoInvitacion } = require('../auth/privacidad');
const { SIN_APODO, apodoDe } = require('../utils/apodo');

// Por invitación, los comentarios son de quienes tienen un enlace (o ya usaron uno), el creador y moderación
async function accedeAComentarios(req, encuesta) {
  if (encuesta.modo !== 'invitacion' || esDuenio(req, encuesta.id_usuario)) return true;
  if (await votanteInvitado(req, encuesta.id_encuesta) || await cuentaUsoInvitacion(req, encuesta)) return true;
  return !!req.user && esAdmin(req.user);
}

const MODOS_COMENTARIO = ['no', 'publicos', 'registrados'];
const RAICES_POR_TANDA = 10;
const RESPUESTAS_POR_TANDA = 5;
const maxNiveles = () => {
  const n = parseInt(process.env.COMENTARIOS_MAX_NIVELES, 10);
  return n > 0 ? n : 20;
};

const error = (res, status, codigo, message) => res.status(status).json({ success: false, message, error: codigo });
const buscarEncuesta = (id) => db('encuesta').where({ id_encuesta: id }).first();
const sinEncuesta = (res) => error(res, 404, 'POLL_NOT_FOUND', 'Encuesta no encontrada');
const texto = (v) => (typeof v === 'string' ? v.trim() : '');

// Atrapa errores de cada manejador para no dejar pedidos colgados
const seguro = (fn) => (req, res, next) => fn(req, res).catch(next);

async function estadoAutor(req) {
  if (!req.user) return { acepto_reglamento: false, suspendido: false, es_admin: false };
  const id = String(req.user.id);
  const [aceptacion, sancion, admin] = await Promise.all([
    db('aceptacion_reglamento').where({ id_usuario: id, version: VERSION_REGLAMENTO }).first(),
    db('sancion').where({ id_usuario: id }).first(),
    esAdmin(req.user)
  ]);
  return { acepto_reglamento: !!aceptacion, suspendido: !!sancion, motivo_suspension: sancion?.motivo, es_admin: admin };
}

// Árbol de lo que ve esta persona. Se muestra lo visible (y lo propio oculto); un comentario eliminado u
// oculto con respuestas a la vista queda como marcador, sin autor ni texto, para no cortar el hilo.
async function armarHilos(idEncuesta, yo) {
  const filas = await db('comentario').where({ id_encuesta: idEncuesta })
    .select('id', 'id_padre', 'id_usuario', 'estado').orderBy('id', 'asc');
  const seVe = (c) => c.estado === 'visible' || (c.estado === 'oculto' && c.id_usuario === yo);
  const hijos = new Map(); // id del padre (null: raíz) -> ids de hijos que se muestran, ascendentes
  const marcadores = new Set();
  // Una respuesta siempre tiene id mayor que su padre: de atrás para adelante, los hijos ya están resueltos
  for (let i = filas.length - 1; i >= 0; i--) {
    const c = filas[i];
    if (!seVe(c)) {
      if (!hijos.has(c.id)) continue;
      marcadores.add(c.id);
    }
    if (!hijos.has(c.id_padre)) hijos.set(c.id_padre, []);
    hijos.get(c.id_padre).unshift(c.id);
  }
  return { hijos, marcadores, total: filas.filter(seVe).length };
}

// El apodo vigente de cada autor. autor_nombre no se publica: en los comentarios anteriores a los
// apodos guarda el nombre de la cuenta.
const conApodo = () => db('comentario as c').leftJoin('usuario as u', 'u.id_usuario', 'c.id_usuario').select('c.*', 'u.apodo');

// Nunca se publica el nombre, el correo ni el id de la cuenta
const publicar = (c, yo, respuestas, marcador) => {
  const posicion = { id: c.id, id_padre: c.id_padre, nivel: c.nivel, respuestas };
  if (marcador) return { ...posicion, marcador: true };
  return {
    ...posicion,
    autor: c.apodo || SIN_APODO,
    texto: c.texto,
    fecha: c.fecha_creacion,
    propio: c.id_usuario === yo,
    oculto: c.estado === 'oculto',
    motivo: c.estado === 'oculto' ? c.motivo : undefined
  };
};

// GET /api/encuestas/:id/comentarios?padre=&cursor=
// Sin padre: comentarios raíz, más nuevos primero, de a 10. Con padre: sus respuestas, más antiguas
// primero, de a 5. cursor es el id del último recibido.
const listar = seguro(async (req, res) => {
  const encuesta = await buscarEncuesta(req.params.id);
  if (!encuesta) return sinEncuesta(res);
  res.set('Cache-Control', 'no-store');
  const yo = req.user ? String(req.user.id) : null;
  const base = {
    modo: encuesta.comentarios,
    puede_configurar: esDuenio(req, encuesta.id_usuario),
    version_reglamento: VERSION_REGLAMENTO,
    max_caracteres: MAX_COMENTARIO,
    max_niveles: maxNiveles(),
    falta_apodo: !!req.user && !(await apodoDe(req.user.id))
  };
  if (encuesta.comentarios === 'no') return res.json({ success: true, data: { ...base, comentarios: [], total: 0, hay_mas: false } });

  if (!(await accedeAComentarios(req, encuesta))) {
    return res.json({ success: true, data: { ...base, comentarios: [], total: 0, hay_mas: false, requiere_invitacion: true } });
  }

  const entero = (v) => (/^[1-9]\d{0,9}$/.test(v) ? Number(v) : null);
  const padre = entero(req.query.padre);
  const cursor = entero(req.query.cursor);
  if (req.query.padre !== undefined && !padre) return error(res, 404, 'COMMENT_NOT_FOUND', 'Comentario no encontrado');

  const { hijos, marcadores, total } = await armarHilos(encuesta.id_encuesta, yo);
  if (encuesta.comentarios === 'registrados' && !req.user) {
    return res.json({ success: true, data: { ...base, comentarios: [], total, hay_mas: false, requiere_ingreso: true } });
  }
  let ids = hijos.get(padre) || [];
  if (!padre) ids = [...ids].reverse();
  if (cursor) ids = ids.filter((id) => (padre ? id > cursor : id < cursor));
  const tanda = ids.slice(0, padre ? RESPUESTAS_POR_TANDA : RAICES_POR_TANDA);
  const filas = tanda.length ? await conApodo().whereIn('c.id', tanda).orderBy('c.id', padre ? 'asc' : 'desc') : [];
  res.json({
    success: true,
    data: {
      ...base,
      ...(await estadoAutor(req)),
      total,
      hay_mas: ids.length > tanda.length,
      comentarios: filas.map((c) => publicar(c, yo, hijos.get(c.id)?.length || 0, marcadores.has(c.id)))
    }
  });
});

// PUT /api/encuestas/:id/comentarios/configuracion (creador)
const configurar = seguro(async (req, res) => {
  const encuesta = await buscarEncuesta(req.params.id);
  if (!encuesta) return sinEncuesta(res);
  if (!autorizarEscritura(req, res, encuesta, 'No tenés permiso para configurar esta encuesta')) return;
  const modo = req.body?.comentarios;
  if (!MODOS_COMENTARIO.includes(modo)) return error(res, 400, 'INVALID_COMMENT_MODE', 'Opción de comentarios inválida');
  await db.transaction(async (trx) => {
    await trx('encuesta').where({ id_encuesta: encuesta.id_encuesta }).update({ comentarios: modo });
    await registrar('comentarios_configurados', { req, trx, id_encuesta: encuesta.id_encuesta, antes: encuesta.comentarios, despues: modo });
  });
  res.json({ success: true, data: { modo } });
});

// POST /api/encuestas/:id/comentarios (cuenta de Google)
const crear = seguro(async (req, res) => {
  const encuesta = await buscarEncuesta(req.params.id);
  if (!encuesta) return sinEncuesta(res);
  if (encuesta.comentarios === 'no') return error(res, 403, 'COMMENTS_DISABLED', 'Esta encuesta no admite comentarios');
  if (!(await accedeAComentarios(req, encuesta))) return error(res, 403, 'INVITATION_REQUIRED', 'Para comentar necesitás un enlace de invitación válido');
  const cuerpo = texto(req.body?.texto);
  if (!cuerpo || cuerpo.length > MAX_COMENTARIO) {
    return error(res, 400, 'INVALID_COMMENT', `El comentario debe tener entre 1 y ${MAX_COMENTARIO} caracteres`);
  }
  // Todo comentario lleva autoría: sin apodo no se publica
  const yo = String(req.user.id);
  const apodo = await apodoDe(yo);
  if (!apodo) return error(res, 403, 'NICKNAME_REQUIRED', 'Para publicar tenés que elegir un apodo');
  const estado = await estadoAutor(req);
  if (estado.suspendido) return error(res, 403, 'COMMENTS_SUSPENDED', 'Tu cuenta no puede comentar por incumplir el reglamento');
  if (!estado.acepto_reglamento && req.body.acepta_reglamento !== VERSION_REGLAMENTO) {
    return error(res, 403, 'RULES_NOT_ACCEPTED', 'Para comentar tenés que aceptar el reglamento');
  }

  let padre = null;
  const idPadre = req.body.id_padre;
  if (idPadre !== undefined && idPadre !== null) {
    padre = Number.isInteger(idPadre)
      && await db('comentario').where({ id: idPadre, id_encuesta: encuesta.id_encuesta }).first();
    if (!padre) return error(res, 404, 'COMMENT_NOT_FOUND', 'Comentario no encontrado');
    if (padre.estado !== 'visible') return error(res, 409, 'COMMENT_UNAVAILABLE', 'Ese comentario ya no admite respuestas');
    if (padre.nivel >= maxNiveles()) return error(res, 400, 'MAX_DEPTH', 'El hilo llegó al máximo de respuestas anidadas');
  }
  const posicion = { id_padre: padre?.id ?? null, nivel: padre ? padre.nivel + 1 : 1 };

  const id = await db.transaction(async (trx) => {
    if (!estado.acepto_reglamento) {
      await trx('aceptacion_reglamento').insert({ id_usuario: yo, version: VERSION_REGLAMENTO }).onConflict(['id_usuario', 'version']).ignore();
      await registrar('reglamento_aceptado', { req, trx, version: VERSION_REGLAMENTO, declara_mayor_de_18: true });
    }
    const [nuevo] = await trx('comentario').insert({
      id_encuesta: encuesta.id_encuesta, id_usuario: yo, autor_nombre: apodo,
      autor_email: req.user.email || null, texto: cuerpo, ...posicion
    });
    await registrar('comentario_publicado', { req, trx, id_encuesta: encuesta.id_encuesta, id_comentario: nuevo, id_padre: posicion.id_padre, texto: cuerpo, apodo });
    return nuevo;
  });
  eventosSgi.comentarioPublicado({
    id_encuesta: encuesta.id_encuesta, id_comentario: id, id_padre: posicion.id_padre, texto: cuerpo, privada: encuesta.privada, ip: req.ip
  });
  const fila = await conApodo().where('c.id', id).first();
  res.status(201).json({ success: true, data: { id, comentario: publicar(fila, yo, 0, false) } });
});

// DELETE /api/encuestas/:id/comentarios/:comentarioId (su autor). Deja de verse; el registro se conserva.
const eliminar = seguro(async (req, res) => {
  const comentario = await db('comentario').where({ id: req.params.comentarioId, id_encuesta: req.params.id }).first();
  if (!comentario || comentario.id_usuario !== String(req.user.id) || comentario.estado === 'eliminado') {
    return error(res, 404, 'COMMENT_NOT_FOUND', 'Comentario no encontrado');
  }
  await db.transaction(async (trx) => {
    await trx('comentario').where({ id: comentario.id }).update({ estado: 'eliminado' });
    await registrar('comentario_eliminado_por_autor', { req, trx, id_encuesta: comentario.id_encuesta, id_comentario: comentario.id, texto: comentario.texto });
  });
  res.json({ success: true });
});

// POST /api/encuestas/:id/denuncias. Sin cuenta obligatoria: también puede denunciar quien se ve afectado.
const denunciar = seguro(async (req, res) => {
  const encuesta = await buscarEncuesta(req.params.id);
  if (!encuesta) return sinEncuesta(res);
  const { categoria, id_comentario } = req.body || {};
  if (!CATEGORIAS_DENUNCIA.includes(categoria)) return error(res, 400, 'INVALID_REPORT', 'Elegí un motivo');
  const detalle = texto(req.body.detalle).slice(0, 2000);
  const contacto = texto(req.body.contacto).slice(0, 255);
  let comentario = null;
  if (id_comentario !== undefined) {
    comentario = Number.isInteger(id_comentario)
      && await db('comentario').where({ id: id_comentario, id_encuesta: encuesta.id_encuesta }).first();
    if (!comentario) return error(res, 404, 'COMMENT_NOT_FOUND', 'Comentario no encontrado');
  }
  const datos = {
    tipo: comentario ? 'comentario' : 'encuesta',
    id_encuesta: encuesta.id_encuesta,
    id_comentario: comentario?.id ?? null,
    categoria, detalle, contacto,
    id_usuario: req.user ? String(req.user.id) : null
  };
  const numero = await db.transaction(async (trx) => {
    const [id] = await trx('denuncia').insert(datos);
    await registrar('denuncia_recibida', {
      req, trx, ...datos, id_denuncia: id,
      contenido: comentario ? comentario.texto : { titulo: encuesta.titulo, descripcion: encuesta.descripcion }
    });
    return id;
  });
  eventosSgi.denunciaRecibida(numero, categoria);
  res.status(201).json({ success: true, data: { numero } });
});

module.exports = { listar, configurar, crear, eliminar, denunciar, estadoAutor, MODOS_COMENTARIO };
