// Opciones propuestas por usuarios registrados en encuestas ajenas. No existen para nadie más
// hasta que el creador las aprueba.
const db = require('../database/connection');
const VotosController = require('./votosController');
const { estadoAutor } = require('./comentariosController');
const { esDuenio, autorizarEscritura } = require('../auth/propiedad');
const { votanteInvitado, cuentaUsoInvitacion } = require('../auth/privacidad');
const { registrar } = require('../legal/registro');
const { VERSION_REGLAMENTO } = require('../legal/reglamento');
const eventosSgi = require('../utils/eventosSgi');

const { nuevoColor } = require('../utils/colores');
const { apodoDe } = require('../utils/apodo');

const error = (res, status, codigo, message) => res.status(status).json({ success: false, message, error: codigo });
const seguro = (fn) => (req, res, next) => fn(req, res).catch(next);
const buscarEncuesta = (id) => db('encuesta').where({ id_encuesta: id }).first();
const sinEncuesta = (res) => error(res, 404, 'POLL_NOT_FOUND', 'Encuesta no encontrada');
const finalizada = (encuesta) => !!encuesta.fecha_finalizacion && new Date(encuesta.fecha_finalizacion) <= new Date();
const normalizar = (v) => (typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '');
// Sin distinguir mayúsculas ni tildes ("Si" = "sí"); la ñ sigue siendo otra letra
const comparador = new Intl.Collator('es', { sensitivity: 'base' });
const textoValido = (texto) => !!texto && texto.length <= 255;
const textoInvalido = [400, 'INVALID_OPTION', 'El texto de la opción debe tener entre 1 y 255 caracteres'];
const repetida = (existentes, texto) => existentes.some((o) => comparador.compare(normalizar(o.texto_opcion), texto) === 0);
const duplicada = [409, 'DUPLICATE_OPTION', 'Esa opción ya está en la encuesta'];
const yaPropuso = [409, 'ALREADY_CONTRIBUTED', 'Ya propusiste una opción en esta encuesta'];

// Por invitación solo participa quien tiene un código de la encuesta (o ya usó uno con su cuenta)
async function participa(req, encuesta) {
  if (encuesta.modo !== 'invitacion') return true;
  return !!(await votanteInvitado(req, encuesta.id_encuesta)) || cuentaUsoInvitacion(req, encuesta);
}

/**
 * Datos de aportes para el detalle. El creador recibe las propuestas pendientes; los demás,
 * su propia propuesta y si pueden hacer una.
 */
async function resumen(req, encuesta, esPropietario) {
  if (esPropietario) {
    const filas = await db('opcion_propuesta')
      .select('id', 'texto_opcion', 'fecha_creacion')
      .where({ id_encuesta: encuesta.id_encuesta, estado: 'pendiente' })
      .orderBy('id');
    return { aportes_pendientes: filas.map((f) => ({ id: f.id, texto_opcion: f.texto_opcion, fecha: f.fecha_creacion })) };
  }
  const propia = req.user && await db('opcion_propuesta')
    .select('texto_opcion', 'estado')
    .where({ id_encuesta: encuesta.id_encuesta, id_usuario: String(req.user.id) })
    .first();
  if (propia) return { aporte: { propia } };
  if (!encuesta.opciones_abiertas || finalizada(encuesta) || !(await participa(req, encuesta))) {
    return { aporte: null };
  }
  const { acepto_reglamento, suspendido } = await estadoAutor(req);
  return { aporte: { acepto_reglamento, suspendido, falta_apodo: !!req.user && !(await apodoDe(req.user.id)), version_reglamento: VERSION_REGLAMENTO } };
}

// POST /api/encuestas/:id/aportes { texto_opcion, acepta_reglamento } (cuenta de Google, no el creador)
const crear = seguro(async (req, res) => {
  const encuesta = await buscarEncuesta(req.params.id);
  if (!encuesta) return sinEncuesta(res);
  if (esDuenio(req, encuesta.id_usuario)) {
    return error(res, 400, 'OWNER_CANNOT_CONTRIBUTE', 'Ya sos quien creó esta encuesta');
  }
  if (!encuesta.opciones_abiertas) return error(res, 403, 'CONTRIBUTIONS_DISABLED', 'Esta encuesta no admite opciones nuevas');
  if (!(await participa(req, encuesta))) {
    return error(res, 403, 'INVITATION_REQUIRED', 'Para proponer una opción necesitás un enlace de invitación válido');
  }
  const texto = normalizar(req.body?.texto_opcion);
  if (!textoValido(texto)) return error(res, ...textoInvalido);
  // Mismas condiciones de autoría que para comentar
  const apodo = await apodoDe(req.user.id);
  if (!apodo) return error(res, 403, 'NICKNAME_REQUIRED', 'Para publicar tenés que elegir un apodo');
  const estado = await estadoAutor(req);
  if (estado.suspendido) return error(res, 403, 'CONTRIBUTIONS_SUSPENDED', 'Tu cuenta no puede publicar por incumplir el reglamento');
  if (!estado.acepto_reglamento && req.body.acepta_reglamento !== VERSION_REGLAMENTO) {
    return error(res, 403, 'RULES_NOT_ACCEPTED', 'Para proponer una opción tenés que aceptar el reglamento');
  }

  const yo = String(req.user.id);
  // Con la fila de la encuesta bloqueada, dos pedidos simultáneos no dan dos propuestas
  const rechazo = await db.transaction(async (trx) => {
    const actual = await trx('encuesta').where({ id_encuesta: encuesta.id_encuesta }).forUpdate().first();
    if (!actual) return [404, 'POLL_NOT_FOUND', 'Encuesta no encontrada'];
    if (actual.retirada) return [410, 'POLL_REMOVED', 'Esta encuesta fue retirada por moderación'];
    if (!actual.opciones_abiertas) return [403, 'CONTRIBUTIONS_DISABLED', 'Esta encuesta no admite opciones nuevas'];
    if (finalizada(actual)) return [400, 'POLL_FINISHED', 'No se pueden proponer opciones en una encuesta finalizada'];
    // Las rechazadas también cuentan: así no se puede insistir
    if (await trx('opcion_propuesta').where({ id_encuesta: actual.id_encuesta, id_usuario: yo }).first()) return yaPropuso;
    if (repetida(await trx('opcion_encuesta').where({ id_encuesta: actual.id_encuesta }), texto)) return duplicada;

    if (!estado.acepto_reglamento) {
      await trx('aceptacion_reglamento').insert({ id_usuario: yo, version: VERSION_REGLAMENTO }).onConflict(['id_usuario', 'version']).ignore();
      await registrar('reglamento_aceptado', { req, trx, version: VERSION_REGLAMENTO, declara_mayor_de_18: true });
    }
    const [id_propuesta] = await trx('opcion_propuesta').insert({ id_encuesta: actual.id_encuesta, id_usuario: yo, texto_opcion: texto });
    await registrar('opcion_propuesta', { req, trx, id_encuesta: actual.id_encuesta, id_propuesta, despues: texto, apodo });
    return null;
  });
  if (rechazo) return error(res, ...rechazo);

  eventosSgi.encuestaModificada(encuesta.id_encuesta, { accion: 'opcion_propuesta', despues: { texto_opcion: texto } });
  res.status(201).json({ success: true, data: { texto_opcion: texto, estado: 'pendiente' } });
});

// PUT /api/encuestas/:id/aportes/configuracion { opciones_abiertas } (creador)
const configurar = seguro(async (req, res) => {
  const encuesta = await buscarEncuesta(req.params.id);
  if (!encuesta) return sinEncuesta(res);
  if (!autorizarEscritura(req, res, encuesta, 'No tenés permiso para configurar esta encuesta')) return;
  const abiertas = req.body?.opciones_abiertas;
  if (typeof abiertas !== 'boolean') return error(res, 400, 'INVALID_SETTING', 'opciones_abiertas debe ser verdadero o falso');
  if (finalizada(encuesta)) return error(res, 400, 'POLL_FINISHED', 'La encuesta ya finalizó');
  await db.transaction(async (trx) => {
    await trx('encuesta').where({ id_encuesta: encuesta.id_encuesta }).update({ opciones_abiertas: abiertas });
    await registrar('opciones_abiertas_configurado', {
      req, trx, id_encuesta: encuesta.id_encuesta, antes: !!encuesta.opciones_abiertas, despues: abiertas
    });
  });
  res.json({ success: true, data: { opciones_abiertas: abiertas } });
});

// Carga la encuesta del creador para resolver una propuesta. Devuelve null si ya respondió.
async function propia(req, res) {
  const encuesta = await buscarEncuesta(req.params.id);
  if (!encuesta) { sinEncuesta(res); return null; }
  if (!autorizarEscritura(req, res, encuesta, 'No tenés permiso para administrar esta encuesta')) return null;
  return encuesta;
}

async function pendiente(trx, req, id_encuesta) {
  return trx('opcion_propuesta').where({ id: req.params.propuestaId, id_encuesta, estado: 'pendiente' }).first();
}
const sinPropuesta = [404, 'PROPOSAL_NOT_FOUND', 'Esa propuesta no existe o ya fue resuelta'];

// PUT /api/encuestas/:id/aportes/:propuestaId/aprobar { texto_opcion? } (creador). Con texto, la edita.
const aprobar = seguro(async (req, res) => {
  const encuesta = await propia(req, res);
  if (!encuesta) return;
  const editado = req.body?.texto_opcion;
  if (editado !== undefined && !textoValido(normalizar(editado))) return error(res, ...textoInvalido);

  let opcion;
  const rechazo = await db.transaction(async (trx) => {
    const actual = await trx('encuesta').where({ id_encuesta: encuesta.id_encuesta }).forUpdate().first();
    if (!actual) return [404, 'POLL_NOT_FOUND', 'Encuesta no encontrada'];
    if (finalizada(actual)) return [400, 'POLL_FINISHED', 'No se pueden agregar opciones a una encuesta finalizada'];
    const propuesta = await pendiente(trx, req, actual.id_encuesta);
    if (!propuesta) return sinPropuesta;
    const texto = editado === undefined ? propuesta.texto_opcion : normalizar(editado);
    const existentes = await trx('opcion_encuesta').where({ id_encuesta: actual.id_encuesta });
    if (repetida(existentes, texto)) return duplicada;
    const color = nuevoColor(existentes.map((o) => o.color));
    const [id_opcion] = await trx('opcion_encuesta').insert({ id_encuesta: actual.id_encuesta, texto_opcion: texto, color });
    await trx('opcion_propuesta').where({ id: propuesta.id }).update({ estado: 'aprobada', fecha_resolucion: new Date() });
    await registrar('opcion_aprobada', {
      req, trx, id_encuesta: actual.id_encuesta, id_propuesta: propuesta.id, id_opcion,
      antes: propuesta.texto_opcion, despues: texto, autor: propuesta.id_usuario
    });
    opcion = { id_opcion, id_encuesta: actual.id_encuesta, texto_opcion: texto, color };
    return null;
  });
  if (rechazo) return error(res, ...rechazo);

  eventosSgi.encuestaModificada(encuesta.id_encuesta, { accion: 'opcion_aprobada', despues: opcion });
  await VotosController.actualizarResultadoPreliminar(encuesta.id_encuesta);
  res.json({ success: true, data: opcion });
});

// PUT /api/encuestas/:id/aportes/:propuestaId/rechazar (creador). La fila queda: su autor no puede insistir.
const rechazar = seguro(async (req, res) => {
  const encuesta = await propia(req, res);
  if (!encuesta) return;
  const rechazo = await db.transaction(async (trx) => {
    await trx('encuesta').where({ id_encuesta: encuesta.id_encuesta }).forUpdate().first();
    const propuesta = await pendiente(trx, req, encuesta.id_encuesta);
    if (!propuesta) return sinPropuesta;
    await trx('opcion_propuesta').where({ id: propuesta.id }).update({ estado: 'rechazada', fecha_resolucion: new Date() });
    await registrar('opcion_rechazada', {
      req, trx, id_encuesta: encuesta.id_encuesta, id_propuesta: propuesta.id,
      antes: propuesta.texto_opcion, autor: propuesta.id_usuario
    });
    return null;
  });
  if (rechazo) return error(res, ...rechazo);
  res.json({ success: true });
});

module.exports = { resumen, crear, configurar, aprobar, rechazar };
