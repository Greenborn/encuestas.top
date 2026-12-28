const express = require('express');
const router = express.Router();
const M = require('../controllers/moderacionController');
const { authVerificar } = require('../auth/sso');
const { esAdmin, exigirAdmin } = require('../auth/admin');

router.param('id', (req, res, next, valor) => {
  if (/^[1-9]\d{0,9}$/.test(valor)) return next();
  return res.status(404).json({ success: false, message: 'No encontrado', error: 'NOT_FOUND' });
});

// Para que el frontend sepa si mostrar el panel
router.get('/yo', authVerificar, (req, res, next) => esAdmin(req.user)
  .then((admin) => res.json({ success: true, data: { es_admin: admin } }))
  .catch(next));

router.use(authVerificar, exigirAdmin);
router.get('/denuncias', M.denuncias);
router.put('/denuncias/:id', M.resolverDenuncia);
router.get('/comentarios', M.comentarios);
router.put('/comentarios/:id', M.moderarComentario);
router.put('/comentarios/:id/autor', M.moderarAutor);
router.get('/encuestas', M.retiradas);
router.put('/encuestas/:id', M.moderarEncuesta);
router.get('/ips', M.ips);
router.post('/ips', M.bloquearIp);
router.delete('/ips/:id', M.desbloquearIp);
router.get('/integridad', M.integridad);

module.exports = router;
