const { createSsoAuth } = require('@greenborn/express-greenborn-sso-back');
const db = require('../database/connection');
const Usuario = require('../models/Usuario');

// Ver PLAN_PAQUETES_PROPIOS.md, Fase A. Decisión del usuario: opción (b).
// El paquete SOLO verifica token/sesión contra el SSO. No sincroniza usuarios
// ni escribe en la BD: la tabla `usuario` (id_usuario = id SSO) la mantiene este proyecto.
const sso = createSsoAuth({
  knex: db,
  ssoBaseUrl: process.env.URL_AUTH_SERVICE || process.env.SSO_SERVICE_URL || 'https://auth.greenborn.com.ar',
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

function conIdValido(middleware, requerido) {
  return (req, res, next) => middleware(req, res, (err) => {
    if (err || !req.user || idDeCuentaValido(req.user.id)) return next(err);
    req.user = undefined;
    if (!requerido) return next();
    return res.status(401).json({ success: false, message: 'Token inválido' });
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

const authSesionEstricta = conSincronizacionUsuario(conIdValido(sso.authMiddleware, true), true);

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
  authSesionDiferida,
  // Encuestas: verifica sesión + asegura fila en `usuario` (equivale a authSessionMiddleware).
  authSesion: authSesionEstricta,
  authSesionOpcional: conSincronizacionUsuario(conIdValido(sso.authMiddlewareOptional, false), false),
  // Usuarios / estadísticas: solo verifican sesión, sin escribir en `usuario` (equivale a auth.js).
  authVerificar: conIdValido(sso.authMiddleware, true),
  authVerificarOpcional: conIdValido(sso.authMiddlewareOptional, false),
};
