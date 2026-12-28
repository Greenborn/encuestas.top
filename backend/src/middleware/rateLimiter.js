const rateLimit = require('express-rate-limit');
const { claveIp } = require('./anonLimiters');

// Rate limiter general para la API
// Por IP (IPv6 agrupada por /64). 100 era poco para una IP compartida (escuela, red móvil):
// por defecto 600 cada 15 min; configurable con GENERAL_RATE_LIMIT_MAX / GENERAL_RATE_LIMIT_WINDOW_MS.
const generalLimiter = rateLimit({
  windowMs: parseInt(process.env.GENERAL_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.GENERAL_RATE_LIMIT_MAX) || 600,
  keyGenerator: (req) => claveIp(req.ip),
  message: {
    success: false,
    message: 'Demasiadas solicitudes, intenta de nuevo más tarde',
    error: 'RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiter específico para votación
const votingLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutos por defecto
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 10, // 10 votos por ventana por defecto
  message: {
    success: false,
    message: 'Has alcanzado el límite de votos por período de tiempo',
    error: 'VOTING_RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
  // Lo anónimo se limita en anonLimiters.js; este límite sigue igual para encuestas google
  // Por invitación no aplica: cada código vota una sola vez y muchos invitados pueden compartir IP
  skip: (req) => !!req.encuesta && req.encuesta.modo !== 'google',
  // Usar IP + user ID para el rate limiting si está disponible
  keyGenerator: (req) => {
    const userId = req.user?.id || 'anonymous';
    return `${claveIp(req.ip)}-${userId}`;
  }
});

// Rate limiter para creación de encuestas
const createPollLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hora
  max: 5, // máximo 5 encuestas por hora
  message: {
    success: false,
    message: 'Has alcanzado el límite de creación de encuestas por hora',
    error: 'CREATE_POLL_RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
  // Las encuestas anónimas se limitan en anonLimiters.js (por IP)
  skip: (req) => req.modoEncuesta === 'anonima' || (req.modoEncuesta === 'invitacion' && !req.user),
  keyGenerator: (req) => {
    const userId = req.user?.id || claveIp(req.ip);
    return `create-poll-${userId}`;
  }
});

// Subida de portadas: procesar imágenes cuesta CPU
const portadaLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: {
    success: false,
    message: 'Has alcanzado el límite de imágenes subidas por hora',
    error: 'COVER_RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `portada-${req.user.id}`
});

module.exports = {
  portadaLimiter,
  generalLimiter,
  votingLimiter,
  createPollLimiter
};