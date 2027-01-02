const db = require('../database/connection');
const Usuario = require('../models/Usuario');
const { registrar } = require('../legal/registro');
const { normalizarApodo, errorApodo, apodoDe } = require('../utils/apodo');

const error = (res, status, codigo, message) => res.status(status).json({ success: false, message, error: codigo });
const seguro = (fn) => (req, res, next) => fn(req, res).catch(next);

// GET /api/usuarios/perfil
const obtener = seguro(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: { apodo: await apodoDe(req.user.id) } });
});

// PUT /api/usuarios/apodo { apodo }. Queda en el registro legal: el cambio alcanza a lo ya publicado.
const definirApodo = seguro(async (req, res) => {
  const apodo = normalizarApodo(req.body?.apodo);
  const motivo = errorApodo(apodo);
  if (motivo) return error(res, 400, 'INVALID_NICKNAME', motivo);
  const id = String(req.user.id);
  if (await db('sancion').where({ id_usuario: id }).first()) {
    return error(res, 403, 'NICKNAME_SUSPENDED', 'Tu cuenta no puede cambiar el apodo por incumplir el reglamento');
  }
  const antes = await apodoDe(id);
  if (antes !== apodo) {
    try {
      await db.transaction(async (trx) => {
        await Usuario.actualizar(id, { apodo }, trx);
        await registrar('apodo_definido', { req, trx, antes, despues: apodo });
      });
    } catch (e) {
      if (e.code !== 'ER_DUP_ENTRY') throw e;
      return error(res, 409, 'NICKNAME_TAKEN', 'Ese apodo ya lo usa otra persona');
    }
  }
  res.json({ success: true, data: { apodo } });
});

module.exports = { obtener, definirApodo };
