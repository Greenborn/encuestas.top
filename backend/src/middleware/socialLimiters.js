const rateLimit = require('express-rate-limit');
const { claveIp } = require('./anonLimiters');

const limitador = (max, clave, message) => rateLimit({
  windowMs: 60 * 60 * 1000,
  max,
  keyGenerator: clave,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message, error: 'RATE_LIMIT_EXCEEDED' }
});

const comentarioLimiter = limitador(parseInt(process.env.COMENTARIOS_LIMIT, 10) || 20,
  (req) => `comentario-${req.user.id}`, 'Publicaste demasiados comentarios. Probá de nuevo más tarde.');
const denunciaLimiter = limitador(parseInt(process.env.DENUNCIAS_LIMIT, 10) || 10,
  (req) => `denuncia-${claveIp(req.ip)}`, 'Enviaste demasiadas denuncias. Probá más tarde o escribinos por correo.');

const aporteLimiter = limitador(parseInt(process.env.APORTES_LIMIT, 10) || 10,
  (req) => `aporte-${req.user.id}`, 'Sumaste demasiadas opciones. Probá de nuevo más tarde.');

const apodoLimiter = limitador(parseInt(process.env.APODO_LIMIT, 10) || 10,
  (req) => `apodo-${req.user.id}`, 'Cambiaste el apodo demasiadas veces. Probá de nuevo más tarde.');

module.exports = { comentarioLimiter, denunciaLimiter, aporteLimiter, apodoLimiter };
