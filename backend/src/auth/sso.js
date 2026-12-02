const { createSsoAuth } = require('@greenborn/express-greenborn-sso-back');
const db = require('../config/database');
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

module.exports = {
  sso,
  // Encuestas: verifica sesión + asegura fila en `usuario` (equivale a authSessionMiddleware).
  authSesion: conSincronizacionUsuario(sso.authMiddleware, true),
  authSesionOpcional: conSincronizacionUsuario(sso.authMiddlewareOptional, false),
  // Usuarios / estadísticas: solo verifican sesión, sin escribir en `usuario` (equivale a auth.js).
  authVerificar: sso.authMiddleware,
  authVerificarOpcional: sso.authMiddlewareOptional,
};
