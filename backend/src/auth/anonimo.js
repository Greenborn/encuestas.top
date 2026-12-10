const crypto = require('crypto');

const COOKIE_NAME = 'encuestas_top_anon';
const HEADER_NAME = 'x-anon-token';
const COOKIE_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;
const MIN_SECRET_LENGTH = 32;
const ID_RE = /^[0-9a-f]{64}$/;
const SIG_RE = /^[0-9a-f]{64}$/;

// Lee ANON_SECRET en cada uso (dotenv puede cargarse después de requerir este módulo).
function obtenerSecreto() {
  const secreto = process.env.ANON_SECRET;
  if (typeof secreto !== 'string' || secreto.length < MIN_SECRET_LENGTH) {
    throw new Error(`ANON_SECRET es obligatorio y debe tener al menos ${MIN_SECRET_LENGTH} caracteres`);
  }
  return secreto;
}

// Lanza si la configuración no es válida. Se llama al arrancar el servidor.
function validarConfiguracion() {
  obtenerSecreto();
}

function anonHabilitado() {
  const v = String(process.env.ANON_ENABLED || '').trim().toLowerCase();
  return v === 'true' || v === '1';
}

function firmar(id) {
  return crypto.createHmac('sha256', obtenerSecreto()).update(id).digest('hex');
}

function generarToken() {
  const id = crypto.randomBytes(32).toString('hex');
  return `${id}.${firmar(id)}`;
}

// Devuelve { id, token } si el token es válido; null en cualquier otro caso. Nunca lanza por la entrada.
function verificarToken(token) {
  if (typeof token !== 'string' || token.length !== 129) return null;
  const partes = token.split('.');
  if (partes.length !== 2) return null;
  const [id, firma] = partes;
  if (!ID_RE.test(id) || !SIG_RE.test(firma)) return null;
  const esperada = Buffer.from(firmar(id), 'hex');
  const recibida = Buffer.from(firma, 'hex');
  if (esperada.length !== recibida.length) return null;
  if (!crypto.timingSafeEqual(esperada, recibida)) return null;
  return { id, token };
}

// Id que se guarda en usuario.id_usuario
function idUsuarioAnonimo(id) {
  return 'anon_' + crypto.createHash('sha256').update(id).digest('hex');
}

function opcionesCookie() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_MAX_AGE_MS
  };
}

function fijarCookie(res, token) {
  res.cookie(COOKIE_NAME, token, opcionesCookie());
}

/**
 * Middleware: deja req.anon = { cookie, header } con { id, token } o null.
 * Solo lectura: no escribe nada ni exige nada. No registra tokens.
 */
function cargarAnon(req, res, next) {
  let cookie = null;
  let header = null;
  try {
    cookie = verificarToken(req.cookies && req.cookies[COOKIE_NAME]);
    header = verificarToken(req.headers[HEADER_NAME]);
  } catch (e) {
    cookie = null;
    header = null;
  }
  req.anon = { cookie, header };
  next();
}

// Hashes (id_usuario guardados) de todas las identidades válidas de la petición, sin repetir.
function idsAnonimos(req) {
  const anon = req.anon || {};
  const hashes = [];
  for (const ident of [anon.cookie, anon.header]) {
    if (ident) {
      const h = idUsuarioAnonimo(ident.id);
      if (!hashes.includes(h)) hashes.push(h);
    }
  }
  return hashes;
}

// Identidad con la que se escribe: la cookie si es válida; si no, la cabecera.
function identidadEscritura(req) {
  const anon = req.anon || {};
  return anon.cookie || anon.header || null;
}

// Si solo llegó la cabecera, se recrea la cookie.
function recrearCookieSiFalta(req, res) {
  const anon = req.anon || {};
  if (!anon.cookie && anon.header) fijarCookie(res, anon.header.token);
}

function responderAnonDeshabilitado(res) {
  return res.status(403).json({
    success: false,
    message: 'Las encuestas sin cuenta están deshabilitadas',
    error: 'ANON_DISABLED'
  });
}

function responderAnonRequerido(res) {
  return res.status(403).json({
    success: false,
    message: 'Se requiere una identidad anónima válida (cabecera X-Anon-Token)',
    error: 'ANON_REQUIRED'
  });
}

// Debe ir después de cargarAnon. Escribir como anónimo exige la cabecera válida.
function exigirAnon(req, res) {
  if (!req.anon || !req.anon.header) {
    responderAnonRequerido(res);
    return false;
  }
  recrearCookieSiFalta(req, res);
  return true;
}

/**
 * GET /api/anonimo/sesion
 */
function sesion(req, res) {
  res.set('Cache-Control', 'no-store');
  const { cookie, header } = req.anon;

  // Conflicto (dos tokens válidos distintos): se devuelve el de la cabecera y no se toca la cookie,
  // para que el cliente conserve ambos y votar siga revisando los dos.
  if (cookie && header && cookie.id !== header.id) {
    return res.json({ success: true, data: { token: header.token, nueva: false } });
  }
  if (header) {
    recrearCookieSiFalta(req, res);
    return res.json({ success: true, data: { token: header.token, nueva: false } });
  }
  if (cookie) {
    return res.json({ success: true, data: { token: cookie.token, nueva: false } });
  }
  if (!anonHabilitado()) return responderAnonDeshabilitado(res);
  const token = generarToken();
  fijarCookie(res, token);
  return res.json({ success: true, data: { token, nueva: true } });
}

module.exports = {
  COOKIE_NAME,
  opcionesCookie,
  validarConfiguracion,
  anonHabilitado,
  generarToken,
  verificarToken,
  idUsuarioAnonimo,
  cargarAnon,
  idsAnonimos,
  identidadEscritura,
  recrearCookieSiFalta,
  responderAnonDeshabilitado,
  responderAnonRequerido,
  exigirAnon,
  sesion
};
