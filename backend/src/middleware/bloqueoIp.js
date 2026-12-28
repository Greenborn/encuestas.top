const db = require('../database/connection');
const { claveIp } = require('./anonLimiters');

// Frena publicar, votar y editar desde una IP bloqueada. Leer, borrar lo propio y denunciar siguen permitidos.
async function bloqueoIp(req, res, next) {
  if (!['POST', 'PUT'].includes(req.method) || /\/denuncias\/?$/i.test(req.path)) return next();
  try {
    if (!(await db('ip_bloqueada').where({ clave: claveIp(req.ip) }).first())) return next();
    res.status(403).json({
      success: false,
      message: 'Tu conexión está bloqueada por incumplir el reglamento',
      error: 'IP_BLOCKED'
    });
  } catch (error) {
    next(error);
  }
}

module.exports = bloqueoIp;
