// "Reportar este elemento" (Alt + clic derecho): el navegador envía acá y la API reenvía al SGI.
// Así el límite por IP se aplica en nuestro servidor a todos, con o sin cuenta.
// Las rutas y respuestas son las que espera @greenborn/vue-greenborn-reporte-contextual.
const express = require('express');
const rateLimit = require('express-rate-limit');
const { claveIp } = require('../middleware/anonLimiters');

const RUTA_SGI = '/api/public/notas-desarrollo';
const router = express.Router();

const limitador = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: parseInt(process.env.REPORTES_LIMIT, 10) || 5,
  keyGenerator: (req) => `reporte-${claveIp(req.ip)}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: false, message: 'Enviaste demasiados reportes. Probá de nuevo más tarde.' }
});

const sinServicio = (res) => res.status(502).json({ status: false, message: 'No pudimos enviar el reporte. Probá más tarde.' });

// La clave real del SGI no sale del servidor: el paquete solo exige recibir alguna
router.get('/api-key', (req, res) => res.json({ status: true, data: { apiKey: 'mediante-api' } }));

router.post('/', limitador, express.json({ limit: '5mb' }), async (req, res) => {
  const base = (process.env.SGI_REPORTES_URL || 'https://admin.api.greenborn.com.ar').replace(/\/+$/, '');
  try {
    const clave = await (await fetch(`${base}${RUTA_SGI}/api-key`, { signal: AbortSignal.timeout(10000) })).json();
    const respuesta = await fetch(`${base}${RUTA_SGI}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Api-Key': clave.data.apiKey },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(20000)
    });
    res.status(respuesta.status).json(await respuesta.json());
  } catch (err) {
    // Sin el cuerpo en el log: puede llevar datos personales
    console.error('No se pudo reenviar el reporte al SGI:', err.message);
    sinServicio(res);
  }
});

module.exports = router;
