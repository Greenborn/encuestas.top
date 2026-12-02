const express = require('express');
const router = express.Router();
const VotosController = require('../controllers/votosController');
const { authVerificar } = require('../auth/sso');

// Rutas de usuario
router.get('/mis-votos', 
  authVerificar, 
  VotosController.obtenerMisVotos
);

module.exports = router;