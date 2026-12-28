const express = require('express');
const router = express.Router();
const VotosController = require('../controllers/votosController');
const { authVerificar } = require('../auth/sso');
const eventosSgi = require('../utils/eventosSgi');

// Rutas de usuario
router.get('/mis-votos', 
  authVerificar, 
  VotosController.obtenerMisVotos
);

// El ingreso se completa entre el navegador y el SSO: el frontend avisa aquí al terminar
router.post('/sesion', authVerificar, (req, res) => {
  eventosSgi.inicioSesion(req);
  res.status(204).end();
});

module.exports = router;