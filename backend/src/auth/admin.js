// Administradores: se designan solo desde la consola del servidor (scripts/admin.js).
const db = require('../database/connection');

async function esAdmin(user) {
  if (!user) return false;
  const identificadores = [String(user.id)];
  if (typeof user.email === 'string' && user.email) identificadores.push(user.email.trim().toLowerCase());
  return !!(await db('administrador').whereIn('identificador', identificadores).first());
}

// Después de authVerificar
async function exigirAdmin(req, res, next) {
  try {
    if (await esAdmin(req.user)) return next();
    res.status(403).json({ success: false, message: 'Solo para moderadores', error: 'ADMIN_REQUIRED' });
  } catch (error) {
    next(error);
  }
}

module.exports = { esAdmin, exigirAdmin };
