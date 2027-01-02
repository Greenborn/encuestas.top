const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
require('dotenv').config();
const { version } = require('../package.json');

// Importar rutas
const encuestasRoutes = require('./routes/encuestas');
const anonimoRoutes = require('./routes/anonimo');
const usuariosRoutes = require('./routes/usuarios');
const estadisticasRoutes = require('./routes/estadisticas');
const moderacionRoutes = require('./routes/moderacion');
const reportesRoutes = require('./routes/reportes');

// Importar middlewares
const { directorio: directorioPortadas } = require('./utils/portadas');
const { generalLimiter } = require('./middleware/rateLimiter');

const app = express();

// Permitir obtener la IP real del cliente solo si el proxy es local (loopback)
// Esto evita vulnerabilidades con express-rate-limit
app.set('trust proxy', 'loopback');

// Configuración de seguridad
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
  crossOriginEmbedderPolicy: false
}));

// Configuración de CORS
const corsOptions = {
  origin: process.env.CORS_ORIGIN || 'http://localhost:5177',
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Anon-Token', 'X-Invitacion', 'X-Api-Key'],
  exposedHeaders: ['Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'RateLimit-Policy']
};

app.use(cors(corsOptions));

// Portadas: bajo /api para que las alcance el mismo proxy. Antes del límite general (un listado pide
// muchas imágenes). El nombre cambia con cada subida, por eso se cachean como inmutables.
// Solo se publican las variantes de portada: nada más de PORTADAS_DIR (p. ej. subidas parciales).
const PORTADA_PUBLICA = /^\/[0-9a-f]{32}-(full|og|card|mini)\.jpg$/;
const servirPortadas = express.static(directorioPortadas(), {
  index: false,
  dotfiles: 'deny', // .retiradas: imágenes retiradas por moderación
  immutable: true,
  maxAge: '30d',
  // helmet pone same-origin: la web está en otro origen que la API
  setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
});
app.use('/api/portadas', (req, res, next) => (PORTADA_PUBLICA.test(req.path) ? servirPortadas(req, res, next) : next()));

// Rate limiting general
app.use(generalLimiter);

// Antes del parser general: la captura de un reporte supera su límite de tamaño
app.use('/api/public/notas-desarrollo', reportesRoutes);

// Middlewares de parsing
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
// Después de leer el cuerpo: así el contexto llega a las rutas
app.use(require('./auth/ssoClienteIp').recordarIp);

// Middleware de logging
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  // Sin IP en el log (privacidad, plan sección 8)
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'API de Encuestas funcionando correctamente',
    timestamp: new Date().toISOString(),
    version
  });
});

// Rutas principales
app.use('/api/encuestas', encuestasRoutes);
app.use('/api/anonimo', anonimoRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/estadisticas', estadisticasRoutes);
app.use('/api/moderacion', moderacionRoutes);

// Ruta para manejar endpoints no encontrados
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint no encontrado',
    path: req.originalUrl
  });
});

// Middleware de manejo de errores global
app.use((error, req, res, next) => {
  // Cuerpo demasiado grande (JSON o urlencoded)
  if (error && (error.type === 'entity.too.large' || error.status === 413)) {
    return res.status(413).json({
      success: false,
      message: 'El cuerpo de la solicitud es demasiado grande',
      error: 'PAYLOAD_TOO_LARGE'
    });
  }

  console.error('Error no manejado:', error);

  // Error de validación de JSON
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({
      success: false,
      message: 'JSON inválido en el cuerpo de la solicitud'
    });
  }

  // Error de límite de tamaño
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      message: 'El archivo es demasiado grande'
    });
  }

  // Error genérico
  res.status(500).json({
    success: false,
    message: 'Error interno del servidor',
    ...(process.env.NODE_ENV === 'development' && { error: error.message })
  });
});

module.exports = app;