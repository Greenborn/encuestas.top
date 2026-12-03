const net = require('net');
const rateLimit = require('express-rate-limit');
const { anonHabilitado } = require('../auth/anonimo');

/**
 * Límites por IP para todo lo anónimo (Fase 3). No dependen de la cookie, del token ni de
 * Authorization: la clave es solo la IP (más el id de la encuesta en el límite por encuesta).
 *
 * Decisión sobre intentos inválidos: los pedidos que terminan en 4xx/5xx (datos inválidos, "ya
 * votaste", opción inexistente, error interno) se DEVUELVEN al cupo (skipFailedRequests), así un
 * error legítimo no bloquea a una escuela entera. Solo cuentan los pedidos que se completan con
 * éxito (identidad emitida, encuesta creada, voto registrado). El abuso con pedidos inválidos
 * queda acotado por generalLimiter (por IP, GENERAL_RATE_LIMIT_MAX) y no cambia datos ni cupos.
 * Los pedidos rechazados antes de llegar acá (403 ANON_REQUIRED / ANON_DISABLED) tampoco cuentan.
 *
 * El almacén es en memoria: se reinicia con el proceso y es por proceso (si hay varios procesos
 * o instancias, cada uno cuenta aparte).
 */

function entero(nombre, defecto) {
  const n = parseInt(process.env[nombre], 10);
  return Number.isInteger(n) && n > 0 ? n : defecto;
}

// "::ffff:1.2.3.4" o "::ffff:102:304" -> "1.2.3.4"; IPv6 -> prefijo /64; IPv4 igual.
function claveIp(ip) {
  if (typeof ip !== 'string' || !ip) return 'desconocida';
  let s = ip.split('%')[0].trim().toLowerCase();
  if (net.isIPv4(s)) return s;
  if (!net.isIPv6(s)) return 'desconocida';
  // Cola IPv4 embebida -> dos grupos hex
  const m = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (m) {
    const p = m[2].split('.').map(Number);
    s = m[1] + ((p[0] << 8) | p[1]).toString(16) + ':' + ((p[2] << 8) | p[3]).toString(16);
  }
  let grupos;
  if (s.includes('::')) {
    const [a, b] = s.split('::');
    const ga = a ? a.split(':') : [];
    const gb = b ? b.split(':') : [];
    grupos = [...ga, ...Array(8 - ga.length - gb.length).fill('0'), ...gb];
  } else {
    grupos = s.split(':');
  }
  const n = grupos.map((g) => parseInt(g, 16));
  if (n.length !== 8 || n.some((x) => !Number.isInteger(x))) return 'desconocida';
  if (n.slice(0, 5).every((x) => x === 0) && n[5] === 0xffff) {
    return `${n[6] >> 8}.${n[6] & 255}.${n[7] >> 8}.${n[7] & 255}`;
  }
  return 'v6/64:' + n.slice(0, 4).map((x) => x.toString(16)).join(':');
}

const ventana = () => entero('ANON_RATE_WINDOW_MS', 60 * 60 * 1000);

function crearLimitador({ codigo, mensaje, limite, clave, skip }) {
  return rateLimit({
    windowMs: ventana(),
    limit: limite,
    standardHeaders: true, // RateLimit-* y Retry-After en el 429
    legacyHeaders: false,
    skipFailedRequests: true,
    skip,
    keyGenerator: clave,
    handler: (req, res) => {
      res.status(429).json({ success: false, message: mensaje, error: codigo });
    }
  });
}

const soloAnonimaCrear = (req) => !(req.modoEncuesta === 'anonima' || (req.modoEncuesta === 'invitacion' && !req.user));
const soloAnonimaVoto = (req) => !req.encuesta || req.encuesta.modo !== 'anonima';

const identidadNuevaLimiter = crearLimitador({
  codigo: 'ANON_IDENTITY_RATE_LIMIT',
  mensaje: 'Demasiadas identidades nuevas desde esta red. Intentá de nuevo más tarde.',
  limite: entero('ANON_IDENTITY_LIMIT', 20),
  clave: (req) => `id:${claveIp(req.ip)}`,
  // Solo cuenta cuando realmente se va a emitir una identidad nueva (no las recuperadas)
  skip: (req) => !(anonHabilitado() && req.anon && !req.anon.cookie && !req.anon.header)
});

const crearAnonimaLimiter = crearLimitador({
  codigo: 'ANON_CREATE_RATE_LIMIT',
  mensaje: 'Demasiadas encuestas sin cuenta creadas desde esta red. Intentá de nuevo más tarde.',
  limite: entero('ANON_CREATE_LIMIT', 3),
  clave: (req) => `crear:${claveIp(req.ip)}`,
  skip: soloAnonimaCrear
});

const votarAnonimaEncuestaLimiter = crearLimitador({
  codigo: 'ANON_VOTE_RATE_LIMIT',
  mensaje: 'Demasiados votos sin cuenta en esta encuesta desde esta red. Intentá de nuevo más tarde.',
  limite: entero('ANON_VOTE_POLL_LIMIT', 30),
  clave: (req) => `voto:${claveIp(req.ip)}:${Number(req.encuesta.id_encuesta)}`,
  skip: soloAnonimaVoto
});

const votarAnonimaTotalLimiter = crearLimitador({
  codigo: 'ANON_VOTE_RATE_LIMIT',
  mensaje: 'Demasiados votos sin cuenta desde esta red. Intentá de nuevo más tarde.',
  limite: entero('ANON_VOTE_TOTAL_LIMIT', 60),
  clave: (req) => `voto-total:${claveIp(req.ip)}`,
  skip: soloAnonimaVoto
});

module.exports = {
  claveIp,
  identidadNuevaLimiter,
  crearAnonimaLimiter,
  votarAnonimaEncuestaLimiter,
  votarAnonimaTotalLimiter
};
