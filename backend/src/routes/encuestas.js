const express = require('express');
const router = express.Router();
const EncuestasController = require('../controllers/encuestasController');
const OpcionesController = require('../controllers/opcionesController');
const VotosController = require('../controllers/votosController');
const PortadaController = require('../controllers/portadaController');
const { authSesion, authSesionDiferida, authSesionOpcional } = require('../auth/sso');
const { cargarAnon } = require('../auth/anonimo');
const { votingLimiter, createPollLimiter, portadaLimiter } = require('../middleware/rateLimiter');
const { crearAnonimaLimiter, votarAnonimaEncuestaLimiter, votarAnonimaTotalLimiter } = require('../middleware/anonLimiters');

// Solo enteros positivos: la base convertiría "1abc" en 1
for (const nombre of ['id', 'opcionId']) {
  router.param(nombre, (req, res, next, valor) => {
    if (/^[1-9]\d{0,9}$/.test(valor)) return next();
    return res.status(404).json({ success: false, message: 'No encontrado', error: 'NOT_FOUND' });
  });
}

// Rutas de encuestas
// Sesión diferida: con Authorization se valida igual que antes; sin él (o con 400/401) el
// controlador decide según el modo. Las identidades anónimas se leen con cargarAnon.
router.post('/', 
  authSesionDiferida,
  cargarAnon,
  EncuestasController.prepararCreacion,
  crearAnonimaLimiter,
  createPollLimiter,
  EncuestasController.validarCrearEncuesta(),
  EncuestasController.crearEncuesta
);

router.get('/', 
  authSesionOpcional, 
  cargarAnon,
  EncuestasController.listarEncuestas
);

router.get('/:id', 
  authSesionOpcional,
  cargarAnon,
  EncuestasController.obtenerEncuesta
);

router.get('/:id/invitaciones',
  authSesionDiferida,
  cargarAnon,
  EncuestasController.listarInvitaciones
);

router.delete('/:id', 
  authSesionDiferida,
  cargarAnon,
  EncuestasController.eliminarEncuesta
);

// Imagen de portada: solo encuestas creadas con cuenta de Google, y solo su creador
router.post('/:id/portada/subidas',
  authSesion,
  portadaLimiter,
  PortadaController.autorizar,
  PortadaController.iniciarSubida
);

router.put('/:id/portada/subidas/:subida',
  authSesion,
  PortadaController.autorizar,
  PortadaController.leerFragmento,
  PortadaController.recibirFragmento
);

router.put('/:id/portada/recorte',
  authSesion,
  PortadaController.autorizar,
  PortadaController.guardarRecorte
);

router.delete('/:id/portada',
  authSesion,
  PortadaController.autorizar,
  PortadaController.eliminar
);

// Rutas de opciones de encuesta
router.post('/:id/opciones', 
  authSesionDiferida,
  cargarAnon,
  OpcionesController.validarOpcion(),
  OpcionesController.agregarOpcion
);

router.get('/:id/opciones', 
  authSesionOpcional,
  cargarAnon,
  OpcionesController.listarOpciones
);

router.put('/:id/opciones/:opcionId', 
  authSesionDiferida,
  cargarAnon,
  OpcionesController.validarActualizarOpcion(),
  OpcionesController.actualizarOpcion
);

router.delete('/:id/opciones/:opcionId', 
  authSesionDiferida,
  cargarAnon,
  OpcionesController.eliminarOpcion
);

// Rutas de votación
router.post('/:id/votar', 
  authSesionDiferida,
  cargarAnon,
  VotosController.prepararVoto,
  votarAnonimaEncuestaLimiter,
  votarAnonimaTotalLimiter,
  votingLimiter,
  VotosController.validarVoto(),
  VotosController.votar
);

router.get('/:id/resultados', 
  authSesionOpcional,
  cargarAnon,
  VotosController.obtenerResultados
);

module.exports = router;