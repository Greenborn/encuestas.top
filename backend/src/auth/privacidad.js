// Encuestas privadas: quién puede ver los resultados.
// Creador o quien ya votó: por cuenta (modo google), por cookie/cabecera anónima (modo anonima) o por
// el código de invitación usado (cabecera, o la cookie que se fija al votar).
const db = require('../database/connection');
const { idsAnonimos, opcionesCookie } = require('./anonimo');
const { esDuenio } = require('./propiedad');
const { esCodigoValido, idVotanteInvitacion } = require('./invitacion');

const cookieInvitacion = (id_encuesta) => `encuestas_top_inv_${id_encuesta}`;

function recordarInvitacion(res, id_encuesta, codigo) {
  res.cookie(cookieInvitacion(id_encuesta), codigo, opcionesCookie());
}

// Id de votante del código de invitación del visitante, solo si pertenece a la encuesta
async function votanteInvitado(req, id_encuesta) {
  const codigos = [req.headers['x-invitacion'], req.cookies && req.cookies[cookieInvitacion(id_encuesta)]];
  for (const codigo of codigos) {
    if (!esCodigoValido(codigo)) continue;
    if (await db('invitacion').where({ id_encuesta, codigo }).first()) return idVotanteInvitacion(codigo);
  }
  return null;
}

// Con Google obligatorio: la cuenta que ya usó una invitación de la encuesta
async function cuentaUsoInvitacion(req, encuesta) {
  return !!(encuesta.requiere_google && req.user && await db('invitacion')
    .where({ id_encuesta: encuesta.id_encuesta, usado_por: String(req.user.id) }).first());
}

// Requiere cargarAnon y sesión opcional en la ruta
async function puedeVerResultados(req, encuesta) {
  if (!encuesta.privada || esDuenio(req, encuesta.id_usuario)) return true;
  let identidades;
  if (encuesta.modo === 'invitacion') {
    if (await cuentaUsoInvitacion(req, encuesta)) return true;
    const invitado = await votanteInvitado(req, encuesta.id_encuesta);
    identidades = invitado ? [invitado] : [];
  } else {
    identidades = encuesta.modo === 'anonima' ? idsAnonimos(req) : (req.user ? [String(req.user.id)] : []);
  }
  if (!identidades.length) return false;
  return !!(await db('voto_encuesta')
    .where('id_encuesta', encuesta.id_encuesta)
    .whereIn('id_usuario', identidades)
    .first());
}

function responderResultadosPrivados(res) {
  return res.status(403).json({
    success: false,
    message: 'Los resultados de esta encuesta son privados: solo los ven quienes votaron y quien la creó',
    error: 'RESULTS_PRIVATE'
  });
}

module.exports = { recordarInvitacion, votanteInvitado, cuentaUsoInvitacion, puedeVerResultados, responderResultadosPrivados };
