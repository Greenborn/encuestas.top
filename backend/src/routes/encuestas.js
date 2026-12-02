const express = require('express');
const router = express.Router();
const EncuestasController = require('../controllers/encuestasController');
const OpcionesController = require('../controllers/opcionesController');
const VotosController = require('../controllers/votosController');
const { authSesion, authSesionOpcional } = require('../auth/sso');
const { votingLimiter, createPollLimiter } = require('../middleware/rateLimiter');

// Rutas de encuestas
router.post('/', 
  authSesion,
  createPollLimiter,
  EncuestasController.validarCrearEncuesta(),
  EncuestasController.crearEncuesta
);

router.get('/', 
  authSesionOpcional, 
  EncuestasController.listarEncuestas
);

router.get('/:id', 
  authSesionOpcional,
  EncuestasController.obtenerEncuesta
);

router.delete('/:id', 
  authSesion,
  EncuestasController.eliminarEncuesta
);

// Rutas de opciones de encuesta
router.post('/:id/opciones', 
  authSesion,
  OpcionesController.validarOpcion(),
  OpcionesController.agregarOpcion
);

router.get('/:id/opciones', 
  OpcionesController.listarOpciones
);

router.put('/:id/opciones/:opcionId', 
  authSesion,
  OpcionesController.validarActualizarOpcion(),
  OpcionesController.actualizarOpcion
);

router.delete('/:id/opciones/:opcionId', 
  authSesion,
  OpcionesController.eliminarOpcion
);

// Rutas de votación
router.post('/:id/votar', 
  authSesion,
  votingLimiter,
  VotosController.validarVoto(),
  VotosController.votar
);

router.get('/:id/resultados', 
  VotosController.obtenerResultados
);

module.exports = router;