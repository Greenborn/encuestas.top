const express = require('express');
const router = express.Router();
const VotosController = require('../controllers/votosController');
const PerfilController = require('../controllers/perfilController');
const { authVerificar, authSesion } = require('../auth/sso');
const bloqueoIp = require('../middleware/bloqueoIp');
const { apodoLimiter } = require('../middleware/socialLimiters');
const eventosSgi = require('../utils/eventosSgi');

// Rutas de usuario
router.get('/mis-votos', 
  authVerificar, 
  VotosController.obtenerMisVotos
);

router.get('/perfil', authVerificar, PerfilController.obtener);
router.put('/apodo', bloqueoIp, authSesion, apodoLimiter, PerfilController.definirApodo);

// El ingreso se completa entre el navegador y el SSO: el frontend avisa aquí al terminar
router.post('/sesion', authVerificar, (req, res) => {
  eventosSgi.inicioSesion(req);
  res.status(204).end();
});

module.exports = router;