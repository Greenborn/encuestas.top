const { createSsoAuth } = require('@greenborn/express-greenborn-sso-back');
const db = require('../database/connection');
const { crearSsoClient } = require('./ssoClienteIp');
const Usuario = require('../models/Usuario');

// Ver PLAN_PAQUETES_PROPIOS.md, Fase A. Decisión del usuario: opción (b).
// El paquete SOLO verifica token/sesión contra el SSO. No sincroniza usuarios
// ni escribe en la BD: la tabla `usuario` (id_usuario = id SSO) la mantiene este proyecto.
const ssoBaseUrl = process.env.URL_AUTH_SERVICE || process.env.SSO_SERVICE_URL || 'https://auth.greenborn.com.ar';
const sso = createSsoAuth({
  knex: db,
  ssoBaseUrl,
  ssoClient: crearSsoClient({ ssoBaseUrl }),
  logger: console,
  // Sin usuarios locales por token: todo se valida contra el SSO (no lee user_tokens).
  findLocalUserByToken: () => null,
  // req.user queda como el objeto de usuario devuelto por el SSO (id = id SSO string),
  // sin pasar por la tabla `user` del paquete.
  createUserFromSso: (ssoUser) => ssoUser,
  // Usuarios SSO sin email: mismo criterio, se devuelve el usuario SSO tal cual.
  ssoIdLink: { findUser: (_id, ssoUser) => ssoUser },
});

// La propiedad se decide comparando este id: sin id, todas esas cuentas serían la misma ("undefined");
// con prefijo anon_/inv_ se confundiría con una identidad sin cuenta.
function idDeCuentaValido(id) {
  const texto = typeof id === 'string' || Number.isInteger(id) ? String(id) : '';
  return texto.length > 0 && texto.length <= 255 && !/^(anon_|inv_)/.test(texto);
}

// El SSO es compartido: un token de otra app es válido para él, pero no para esta API. Se lee en cada
// uso (dotenv puede cargarse después). Sin SSO_APP_IDS no se filtra, para no dejar a todos afuera.
function appsPermitidas() {
  return new Set(String(process.env.SSO_APP_IDS || '').split(',').map((v) => v.trim()).filter(Boolean));
}

// Cada app_id se registra una sola vez: sirve para saber qué valores configurar
const appsRegistradas = new Set();

function esDeAppPermitida(user) {
  const permitidas = appsPermitidas();
  const appId = typeof user.app_id === 'string' && user.app_id ? user.app_id : null;
  const permitida = permitidas.size === 0 || permitidas.has(appId);
  if ((permitidas.size === 0 || !permitida) && !appsRegistradas.has(appId)) {
    appsRegistradas.add(appId);
    console.warn(`[SSO] ${permitida ? 'Sesión aceptada sin filtrar' : 'Sesión rechazada'}: app_id ${JSON.stringify(appId)}`);
  }
  return permitida;
}

// Se llama al arrancar el servidor
function avisarConfiguracionSso() {
  if (appsPermitidas().size) return;
  console.warn('[SSO] ATENCIÓN: SSO_APP_IDS no está definida: se aceptan sesiones de CUALQUIER app del SSO. Ver .env.example');
}

// Rechaza cuentas con id no utilizable y sesiones de otras apps (o sin app_id)
function conUsuarioValido(middleware, requerido) {
  return (req, res, next) => middleware(req, res, (err) => {
    if (err || !req.user) return next(err);
    let rechazo = null;
    if (!idDeCuentaValido(req.user.id)) {
      rechazo = { success: false, message: 'Token inválido' };
    } else if (!esDeAppPermitida(req.user)) {
      // El token es auténtico: no cuenta como intento fallido en el limitador del paquete
      res.ssoValidSession = true;
      rechazo = { success: false, message: 'Volvé a ingresar para continuar', error: 'SSO_APP_NOT_ALLOWED', require_reauth: true };
    }
    if (!rechazo) return next();
    req.user = undefined;
    if (!requerido) return next();
    return res.status(401).json(rechazo);
  });
}

// Envuelve un middleware del paquete para asegurar la fila en `usuario` (lógica de encuestas).
function conSincronizacionUsuario(middleware, requerido) {
  return (req, res, next) => middleware(req, res, async (err) => {
    if (err) return next(err);
    if (!req.user) return next();
    try {
      const existente = await Usuario.obtenerPorId(req.user.id);
      if (!existente) await Usuario.crear({ id_usuario: req.user.id });
    } catch (error) {
      if (!requerido) return next();
      return res.status(500).json({ success: false, message: 'Error de autenticación', error: error.message });
    }
    next();
  });
}

const authSesionEstricta = conSincronizacionUsuario(conUsuarioValido(sso.authMiddleware, true), true);

// Códigos que, en rutas de sesión diferida, no impiden seguir como anónimo (falta o falla de sesión).
// Cualquier otro (429 del SSO o del limitador, 403 de cuenta suspendida, 500) se devuelve tal cual.
const FALLOS_DIFERIBLES = [400, 401];

/**
 * Sesión diferida para rutas que admiten identidad anónima (crear, votar, borrar, editar opciones).
 * - Sin cabecera Authorization: sigue sin usuario (req.authFallo = null).
 * - Con Authorization: ejecuta el mismo authSesion estricto de antes y NO responde por su cuenta si
 *   falla con 400/401: deja req.authFallo = { status, body } para que el controlador decida.
 *   Los demás errores (429, 403, 500) se responden aquí con el mismo cuerpo que el original.
 * Una falla diferida no cuenta ni reinicia el limitador de intentos de token mientras la petición siga
 * como anónima (igual que las rutas opcionales); si luego se rechaza por la sesión (responderFalloSesion)
 * se contabiliza como antes. Las respondidas aquí también se contabilizan como antes.
 */
function authSesionDiferida(req, res, next) {
  req.authFallo = null;
  if (!req.headers.authorization) return next();

  const oyentesFinish = [];
  const cap = {
    statusCode: 200,
    captura: null,
    status(code) { cap.statusCode = code; return cap; },
    json(body) { cap.captura = { status: cap.statusCode, body }; cap._fin(); return cap; },
    send(body) { cap.captura = { status: cap.statusCode, body }; cap._fin(); return cap; },
    sendStatus(code) { cap.statusCode = code; cap.captura = { status: code, body: null }; cap._fin(); return cap; },
    end() { cap.captura = { status: cap.statusCode, body: null }; cap._fin(); return cap; },
    setHeader(...a) { return res.setHeader(...a); },
    getHeader(...a) { return res.getHeader(...a); },
    set(...a) { res.set(...a); return cap; },
    on(ev, fn) {
      if (ev === 'finish') oyentesFinish.push(fn); else res.on(ev, fn);
      return cap;
    },
    once(ev, fn) { return cap.on(ev, fn); }
  };

  let terminado = false;
  let descartado = false;
  cap._fin = () => {
    if (terminado) return;
    terminado = true;
    const c = cap.captura;
    if (FALLOS_DIFERIBLES.includes(c.status)) {
      descartado = true;
      // Si el controlador termina rechazando por la sesión, el 401 debe contar para el limitador
      // de intentos de token (como cuando authSesion respondía directamente).
      const contar = c.status === 401 && !cap.ssoValidSession;
      req.authFallo = { status: c.status, body: c.body };
      Object.defineProperty(req.authFallo, 'registrar', {
        enumerable: false,
        value: () => { if (contar && sso.rateLimiter) sso.rateLimiter.recordFailure('token', req); }
      });
      return next();
    }
    // Se responde igual que el original; el limitador del paquete ve el estado real al terminar.
    res.status(c.status);
    if (c.body === null) return res.end();
    return typeof c.body === 'string' ? res.send(c.body) : res.json(c.body);
  };

  res.on('finish', () => {
    if (descartado) return;
    cap.statusCode = res.statusCode;
    for (const fn of oyentesFinish) fn();
  });

  authSesionEstricta(req, cap, (err) => {
    if (terminado) return;
    terminado = true;
    return next(err);
  });
}

module.exports = {
  sso,
  avisarConfiguracionSso,
  authSesionDiferida,
  // Encuestas: verifica sesión + asegura fila en `usuario` (equivale a authSessionMiddleware).
  authSesion: authSesionEstricta,
  authSesionOpcional: conSincronizacionUsuario(conUsuarioValido(sso.authMiddlewareOptional, false), false),
  // Usuarios / estadísticas: solo verifican sesión, sin escribir en `usuario` (equivale a auth.js).
  authVerificar: conUsuarioValido(sso.authMiddleware, true),
  authVerificarOpcional: conUsuarioValido(sso.authMiddlewareOptional, false),
};
