const express = require('express');
const router = express.Router();
const { cargarAnon, sesion } = require('../auth/anonimo');
const { identidadNuevaLimiter } = require('../middleware/anonLimiters');

// Crea o recupera la identidad anónima (token firmado). Nunca se cachea.
router.get('/sesion', cargarAnon, identidadNuevaLimiter, sesion);

module.exports = router;
