const express = require('express');
const router = express.Router();
const EstadisticasController = require('../controllers/estadisticasController');
const { authVerificar, authVerificarOpcional } = require('../auth/sso');

// Rutas de estadísticas
router.get('/generales', 
  EstadisticasController.obtenerEstadisticasGenerales
);

router.get('/encuesta/:id/detalladas', 
  authVerificarOpcional,
  EstadisticasController.obtenerEstadisticasEncuesta
);

router.get('/usuario/resumen', 
  authVerificar,
  EstadisticasController.obtenerResumenUsuario
);

module.exports = router;