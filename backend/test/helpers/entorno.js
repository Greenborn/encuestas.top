'use strict';
// Entorno aislado para las pruebas: NO carga backend/.env y NO escribe en public/graficos.
// - Se sustituye `dotenv` en require.cache por un no-op (app.js, sso.js y los knexfile lo llaman).
// - Se definen TODAS las variables que lee el backend antes de requerir nada de src/.
// - Se sustituye src/utils/graficos por una versión que falla (el código acepta ese error) y se
//   protege fs para que nada se escriba bajo public/graficos aunque cambie el código.
const path = require('path');
const fs = require('fs');
const http = require('http');

const RAIZ = path.resolve(__dirname, '..', '..');
const SRC = path.join(RAIZ, 'src');
const GRAFICOS = path.join(RAIZ, 'public', 'graficos');

// ---------- Condiciones para correr las pruebas de integración ----------
function configDbDePrueba(env = process.env) {
  const cfg = {
    host: env.TEST_DB_HOST,
    port: env.TEST_DB_PORT || '3306',
    user: env.TEST_DB_USER,
    password: env.TEST_DB_PASSWORD === undefined ? '' : env.TEST_DB_PASSWORD,
    database: env.TEST_DB_NAME
  };
  const faltan = ['TEST_DB_HOST', 'TEST_DB_USER', 'TEST_DB_NAME'].filter((k) => !env[k]);
  if (faltan.length) return { ok: false, motivo: `faltan variables ${faltan.join(', ')}` };
  return { ok: true, cfg };
}

// Lanza si la base no es claramente de pruebas. Nunca se llama con una base distinta de *_test en localhost.
function exigirBaseSegura(cfg) {
  if (!/_test$/.test(String(cfg.database))) {
    throw new Error(`Me niego a correr: TEST_DB_NAME "${cfg.database}" no termina en _test`);
  }
  if (!['127.0.0.1', 'localhost'].includes(String(cfg.host))) {
    throw new Error(`Me niego a correr: TEST_DB_HOST "${cfg.host}" no es 127.0.0.1 ni localhost`);
  }
}

// ---------- SSO falso ----------
// Tokens "ok:<idUsuario>" son válidos; cualquier otro (o los marcados vencidos) responde 401.
function crearSsoFalso() {
  const vencidos = new Set();
  const server = http.createServer((req, res) => {
    const auth = req.headers.authorization || '';
    const token = auth.replace(/^Bearer /, '');
    const valido = /^ok:[\w-]+$/.test(token) && !vencidos.has(token);
    const enviar = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    // "ok:caducado..." : verify lo rechaza pero extend lo acepta (camino de extensión del paquete)
    const soloExtend = token.startsWith('ok:caducado') && req.url.startsWith('/auth/verify');
    if (!valido || soloExtend) return enviar(401, { success: false, error: 'INVALID_TOKEN', require_reauth: true });
    // Como el SSO real: id, correo y nombre. Los ids "sinnombre..." simulan una cuenta sin nombre.
    const id = token.slice(3);
    const user = id.startsWith('sinnombre') ? { id } : { id, name: `Persona ${id}`, email: `${id}@example.com` };
    // Como el SSO real, informa la app que originó la sesión: "ajeno..." es otra app; "sinapp..." no la informa
    if (!id.startsWith('sinapp')) user.app_id = /ajeno/.test(id) && !id.startsWith('sinnombre') ? 'otra_app' : 'app_pruebas';
    if (req.url.startsWith('/auth/verify')) {
      return enviar(200, { success: true, data: { valid: true, user } });
    }
    if (req.url.startsWith('/auth/extend')) {
      return enviar(200, { success: true, data: { bearer_token: token, user } });
    }
    return enviar(404, { success: false });
  });
  return {
    vencidos,
    async iniciar() {
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      return `http://127.0.0.1:${server.address().port}`;
    },
    async cerrar() { await new Promise((r) => server.close(r)); }
  };
}

// ---------- Variables de entorno ----------
const VARIABLES_BASE = {
  NODE_ENV: 'development', // knexfile solo define development y production
  PORT: '0',
  CORS_ORIGIN: 'http://localhost:5177',
  SSO_APP_IDS: 'app_pruebas,encuestas_top_datos',
  ANON_SECRET: 'secreto-de-pruebas-0123456789abcdef0123456789abcdef',
  ANON_ENABLED: 'true',
  ANON_RATE_WINDOW_MS: '3600000',
  ANON_IDENTITY_LIMIT: '100000',
  ANON_CREATE_LIMIT: '100000',
  ANON_VOTE_POLL_LIMIT: '100000',
  ANON_VOTE_TOTAL_LIMIT: '100000',
  ANON_MAX_DURATION_DAYS: '90',
  GENERAL_RATE_LIMIT_MAX: '100000',
  GENERAL_RATE_LIMIT_WINDOW_MS: '900000',
  RATE_LIMIT_WINDOW_MS: '900000',
  RATE_LIMIT_MAX_REQUESTS: '100000',
  JWT_SECRET: 'no-se-usa',
  DB_PORT: '3306'
};

function definirEntorno(extra = {}) {
  // Las pruebas nunca escriben en public/portadas
  const PORTADAS_DIR = path.join(require('os').tmpdir(), `encuestas-portadas-test-${process.pid}`);
  Object.assign(process.env, VARIABLES_BASE, { PORTADAS_DIR }, extra);
}

function bloquearDotenv() {
  let ruta;
  try { ruta = require.resolve('dotenv', { paths: [RAIZ] }); } catch { return; }
  require.cache[ruta] = {
    id: ruta, filename: ruta, loaded: true, children: [], paths: [],
    exports: { config: () => ({ parsed: {} }), parse: () => ({}) }
  };
}

let fsProtegido = false;
function protegerGraficos() {
  if (fsProtegido) return;
  fsProtegido = true;
  const bajoGraficos = (p) => typeof p === 'string' && path.resolve(p).startsWith(GRAFICOS);
  for (const nombre of ['writeFileSync', 'mkdirSync', 'appendFileSync', 'createWriteStream']) {
    const original = fs[nombre];
    fs[nombre] = function (p, ...resto) {
      if (bajoGraficos(p)) throw new Error('Las pruebas no deben escribir en public/graficos');
      return original.call(this, p, ...resto);
    };
  }
}

function sustituirGraficos() {
  const ruta = path.join(SRC, 'utils', 'graficos.js');
  require.cache[ruta] = {
    id: ruta, filename: ruta, loaded: true, children: [], paths: [],
    exports: { generarGraficoResultados: async () => { throw new Error('gráficos deshabilitados en pruebas'); } }
  };
}

function limpiarCacheSrc() {
  for (const k of Object.keys(require.cache)) {
    if (k.startsWith(SRC + path.sep)) delete require.cache[k];
  }
}

/**
 * Carga src/app.js con un entorno completo y aislado. Devuelve { app, db, cerrar }.
 * Cada llamada vuelve a evaluar el código de src/ (los limitadores leen sus límites al cargarse).
 */
function cargarApp(extra = {}) {
  bloquearDotenv();
  definirEntorno(extra);
  protegerGraficos();
  limpiarCacheSrc();
  sustituirGraficos();
  const app = require(path.join(SRC, 'app.js'));
  const db = require(path.join(SRC, 'database', 'connection.js'));
  return { app, db };
}

module.exports = {
  RAIZ, SRC, GRAFICOS, configDbDePrueba, exigirBaseSegura, crearSsoFalso,
  definirEntorno, bloquearDotenv, protegerGraficos, sustituirGraficos, cargarApp, VARIABLES_BASE
};
