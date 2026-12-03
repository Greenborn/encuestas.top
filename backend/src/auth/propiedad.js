const { idsAnonimos, exigirAnon } = require('./anonimo');

const PREFIJO_ANON = 'anon_';

function esIdAnonimo(idUsuario) {
  return typeof idUsuario === 'string' && idUsuario.startsWith(PREFIJO_ANON);
}

// Misma regla para listado, detalle y escritura:
// dueño cuenta => req.user; dueño anónimo => cualquiera de los ids anónimos válidos (cookie o cabecera).
function esDuenio(req, idPropietario, hashes = idsAnonimos(req)) {
  if (esIdAnonimo(idPropietario)) return hashes.includes(idPropietario);
  return !!req.user && String(req.user.id) === String(idPropietario);
}

function responderFalloSesion(req, res) {
  const f = req.authFallo;
  if (f) {
    if (typeof f.registrar === 'function') f.registrar();
    return res.status(f.status).json(f.body);
  }
  return res.status(401).json({ success: false, message: 'Token de autenticación requerido' });
}

/**
 * Autoriza una escritura sobre una encuesta ya cargada. Responde y devuelve false si no corresponde.
 * - Dueño anónimo: exige X-Anon-Token válida (403 ANON_REQUIRED) y que algún id válido sea el dueño.
 *   La cookie sola no alcanza.
 * - Dueño cuenta: exige sesión (mismos errores que authSesion) y que sea la misma cuenta.
 */
function autorizarEscritura(req, res, encuesta, mensajeNoPermitido) {
  const noPermitido = () => res.status(404).json({
    success: false,
    message: mensajeNoPermitido,
    error: 'POLL_NOT_FOUND_OR_UNAUTHORIZED'
  });

  if (esIdAnonimo(encuesta.id_usuario)) {
    if (!exigirAnon(req, res)) return false;
    if (!esDuenio(req, encuesta.id_usuario)) { noPermitido(); return false; }
    return true;
  }
  if (!req.user) { responderFalloSesion(req, res); return false; }
  if (!esDuenio(req, encuesta.id_usuario)) { noPermitido(); return false; }
  return true;
}

module.exports = { esIdAnonimo, esDuenio, autorizarEscritura, responderFalloSesion };
