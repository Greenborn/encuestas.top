'use strict';
/**
 * Integración contra una base MariaDB/MySQL de PRUEBAS. Se saltea (con aviso) si no se definen
 * TEST_DB_HOST, TEST_DB_USER y TEST_DB_NAME (opcionales: TEST_DB_PORT, TEST_DB_PASSWORD).
 * Se niega a correr si TEST_DB_NAME no termina en _test o si TEST_DB_HOST no es 127.0.0.1/localhost.
 * Aplica las migraciones y VACÍA las tablas de la aplicación en esa base.
 *
 *   TEST_DB_HOST=127.0.0.1 TEST_DB_PORT=3307 TEST_DB_USER=u TEST_DB_PASSWORD=p TEST_DB_NAME=encuestas_test npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const E = require('./helpers/entorno');

const conf = E.configDbDePrueba();
if (!conf.ok) {
  console.warn(`AVISO: pruebas de integración omitidas (${conf.motivo}).`);
  test('integración omitida: sin TEST_DB_*', { skip: conf.motivo }, () => {});
  return;
}
E.exigirBaseSegura(conf.cfg); // lanza: la suite falla en vez de tocar una base ajena

const MS_DIA = 24 * 3600 * 1000;
const manana = () => new Date(Date.now() + 5 * MS_DIA).toISOString().slice(0, 10) + 'T23:59:00';

const sso = E.crearSsoFalso();
let urlSsoCache = null;
const urlSso = async () => (urlSsoCache = urlSsoCache || await sso.iniciar());
const envBase = (urlSso, extra = {}) => ({
  DB_HOST: conf.cfg.host, DB_PORT: String(conf.cfg.port), DB_USER: conf.cfg.user,
  DB_PASSWORD: conf.cfg.password, DB_NAME: conf.cfg.database,
  URL_AUTH_SERVICE: urlSso, SSO_SERVICE_URL: urlSso, ...extra
});

// Arranca una instancia completa del backend con límites propios. Devuelve utilidades.
async function arrancar(extra = {}) {
  const { app, db } = E.cargarApp(envBase(await urlSso(), extra));
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    app, db, base,
    async cerrar() { await new Promise((r) => server.close(r)); await db.destroy(); }
  };
}

// Navegador simulado: guarda la cookie y la copia de localStorage; ambas se pueden borrar por separado.
function navegador(base, { cookies = true } = {}) {
  const n = { cookie: null, local: null };
  n.pedir = async (metodo, ruta, { cuerpo, token = 'local', cookie = 'jar', headers = {} } = {}) => {
    const h = { 'Content-Type': 'application/json', ...headers };
    const t = token === 'local' ? n.local : token;
    if (t) h['X-Anon-Token'] = t;
    const c = cookie === 'jar' ? n.cookie : cookie;
    if (c && cookies) h.Cookie = `encuestas_top_anon=${c}`;
    const r = await fetch(base + ruta, { method: metodo, headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
    for (const linea of sc) {
      const m = linea.match(/^encuestas_top_anon=([^;]*)/);
      if (m && cookies) n.cookie = m[1];
    }
    let json = null;
    try { json = await r.json(); } catch { /* sin cuerpo */ }
    return { status: r.status, json, setCookie: sc, headers: r.headers };
  };
  n.identidad = async () => {
    const r = await n.pedir('GET', '/api/anonimo/sesion');
    if (r.status === 200) n.local = r.json.data.token;
    return r;
  };
  return n;
}

const cuerpoEncuesta = (extra = {}) => ({
  titulo: 'Encuesta de prueba', descripcion: 'desc', fecha_finalizacion: manana(), modo: 'anonima',
  un_voto_por_ip: false, // estas pruebas votan varias veces desde 127.0.0.1; el límite se prueba en comentarios.test.js
  opciones: [{ texto_opcion: 'Si', color: '#112233' }, { texto_opcion: 'No', color: '#445566' }], ...extra
});
const conSesion = (id) => ({ Authorization: `Bearer ok:${id}` });
const Q = '?unique_id=u1';

async function limpiar(db) {
  await db.raw('SET FOREIGN_KEY_CHECKS=0');
  for (const t of ['voto_encuesta', 'invitacion', 'opcion_encuesta', 'encuesta', 'usuario']) await db(t).del();
  await db.raw('SET FOREIGN_KEY_CHECKS=1');
}

let ctx; // instancia principal, con límites altos
const fsx = require('node:fs');
const listarGraficos = () => (fsx.existsSync(E.GRAFICOS) ? fsx.readdirSync(E.GRAFICOS).sort().join('|') : '');
const graficosAntes = listarGraficos();
const silenciar = () => { const o = console.log; console.log = () => {}; return () => { console.log = o; }; };

test.before(async () => {
  const knex = require(path.join(E.RAIZ, 'node_modules', 'knex'));
  const admin = knex({ client: 'mysql2', connection: { host: conf.cfg.host, port: Number(conf.cfg.port), user: conf.cfg.user, password: conf.cfg.password, database: conf.cfg.database } });
  await admin.migrate.latest({ directory: path.join(E.RAIZ, 'src', 'database', 'migrations') });
  await admin.destroy();
  ctx = await arrancar();
  await limpiar(ctx.db);
});
test.after(async () => { if (ctx) await ctx.cerrar(); await sso.cerrar(); });

async function crearAnonima(nav, extra) {
  await nav.identidad();
  const r = await nav.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta(extra) });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data;
}
const votos = (id) => ctx.db('voto_encuesta').where({ id_encuesta: id });

test('identidad: crea token firmado, cookie HttpOnly/Lax/1 anio y no se cachea', async () => {
  const n = navegador(ctx.base);
  const r = await n.identidad();
  assert.equal(r.status, 200);
  assert.equal(r.json.data.nueva, true);
  assert.match(r.json.data.token, /^[0-9a-f]{64}\.[0-9a-f]{64}$/);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const c = r.setCookie[0];
  assert.match(c, /HttpOnly/i); assert.match(c, /SameSite=Lax/i);
  assert.match(c, new RegExp(`Max-Age=${365 * 24 * 3600}`));
  assert.ok(!/Secure/i.test(c), 'Secure solo en producción');
  const otra = await n.identidad();
  assert.equal(otra.json.data.nueva, false);
  assert.equal(otra.json.data.token, r.json.data.token);
});

test('identidad: solo cookie recupera el token; solo cabecera recrea la cookie; basura se ignora', async () => {
  const a = navegador(ctx.base);
  const t = (await a.identidad()).json.data.token;
  const soloCookie = navegador(ctx.base);
  soloCookie.cookie = a.cookie;
  const r1 = await soloCookie.pedir('GET', '/api/anonimo/sesion', { token: null });
  assert.equal(r1.json.data.token, t);
  assert.equal(r1.json.data.nueva, false);
  const soloHeader = navegador(ctx.base);
  const r2 = await soloHeader.pedir('GET', '/api/anonimo/sesion', { token: t, cookie: null });
  assert.equal(r2.json.data.token, t);
  assert.ok(r2.setCookie.some((c) => c.startsWith('encuestas_top_anon=')), 'recrea la cookie');
  const alterado = t.replace(/^./, t[0] === 'a' ? 'b' : 'a');
  const r3 = await navegador(ctx.base).pedir('GET', '/api/anonimo/sesion', { token: alterado, cookie: alterado });
  assert.equal(r3.json.data.nueva, true, 'token alterado = identidad nueva');
  assert.notEqual(r3.json.data.token, alterado);
});

test('crear sin identidad: 403 ANON_REQUIRED; con cookie sola tambien', async () => {
  const n = navegador(ctx.base);
  let r = await n.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta() });
  assert.equal(r.status, 403); assert.equal(r.json.error, 'ANON_REQUIRED');
  await n.identidad();
  r = await n.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta(), token: null });
  assert.equal(r.status, 403); assert.equal(r.json.error, 'ANON_REQUIRED');
});

test('crear sin cuenta: modo anonima, sin id_usuario en la respuesta, dueño solo en este navegador', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n);
  assert.equal(enc.modo, 'anonima');
  assert.ok(!('id_usuario' in enc));
  const det = await n.pedir('GET', `/api/encuestas/${enc.id_encuesta}`);
  assert.equal(det.json.data.es_propietario, true);
  assert.ok(!('id_usuario' in det.json.data));
  const lista = await n.pedir('GET', '/api/encuestas?limit=50');
  assert.ok(lista.json.data.encuestas.every((e) => !('id_usuario' in e)));
  const otro = navegador(ctx.base);
  await otro.identidad();
  assert.equal((await otro.pedir('GET', `/api/encuestas/${enc.id_encuesta}`)).json.data.es_propietario, false);
});

test('crear sin cuenta: modo google sin sesion y modos invalidos se rechazan; opciones y fecha obligatorias', async () => {
  const n = navegador(ctx.base);
  await n.identidad();
  let r = await n.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta({ modo: 'google' }) });
  assert.equal(r.status, 401);
  for (const modo of ['x', 5, null, {}, ['anonima']]) {
    r = await n.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta({ modo }) });
    assert.equal(r.status, 400, JSON.stringify(modo));
    assert.equal(r.json.error, 'INVALID_MODE');
  }
  r = await n.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta({ opciones: [{ texto_opcion: 'solo' }] }) });
  assert.equal(r.status, 400);
  const sinOpc = cuerpoEncuesta(); delete sinOpc.opciones;
  assert.equal((await n.pedir('POST', '/api/encuestas', { cuerpo: sinOpc })).status, 400);
  const sinFecha = cuerpoEncuesta(); delete sinFecha.fecha_finalizacion;
  assert.equal((await n.pedir('POST', '/api/encuestas', { cuerpo: sinFecha })).status, 400);
  const larga = new Date(Date.now() + 200 * MS_DIA).toISOString().slice(0, 10) + 'T23:59:00';
  assert.equal((await n.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta({ fecha_finalizacion: larga }) })).status, 400);
});

test('votar: primero 201, repetido ALREADY_VOTED, recargar muestra ya_voto', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n);
  const op = (await n.pedir('GET', `/api/encuestas/${enc.id_encuesta}`)).json.data.opciones[0].id_opcion;
  const ruta = `/api/encuestas/${enc.id_encuesta}/votar`;
  const v1 = await n.pedir('POST', ruta, { cuerpo: { id_opcion: op } });
  assert.equal(v1.status, 201, JSON.stringify(v1.json));
  const v2 = await n.pedir('POST', ruta, { cuerpo: { id_opcion: op } });
  assert.equal(v2.status, 400); assert.equal(v2.json.error, 'ALREADY_VOTED');
  const det = (await n.pedir('GET', `/api/encuestas/${enc.id_encuesta}`)).json.data;
  assert.equal(det.ya_voto, true); assert.equal(det.puede_votar, false);
  assert.equal((await votos(enc.id_encuesta)).length, 1);
});

test('votar anonimo exige la cabecera: sin ella o solo con cookie 403 ANON_REQUIRED', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n);
  const op = enc.opciones[0].id_opcion;
  const ruta = `/api/encuestas/${enc.id_encuesta}/votar`;
  for (const o of [{ token: null }, { token: null, cookie: null }]) {
    const r = await n.pedir('POST', ruta, { cuerpo: { id_opcion: op }, ...o });
    assert.equal(r.status, 403); assert.equal(r.json.error, 'ANON_REQUIRED');
  }
  assert.equal((await votos(enc.id_encuesta)).length, 0);
});

test('diez votos simultaneos con la misma identidad: queda uno', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n);
  const op = enc.opciones[0].id_opcion;
  const ruta = `/api/encuestas/${enc.id_encuesta}/votar`;
  const rs = await Promise.all(Array.from({ length: 10 }, () => n.pedir('POST', ruta, { cuerpo: { id_opcion: op } })));
  assert.equal(rs.filter((r) => r.status === 201).length, 1, rs.map((r) => r.status).join());
  assert.equal(rs.filter((r) => r.status === 400 && r.json.error === 'ALREADY_VOTED').length, 9);
  assert.equal((await votos(enc.id_encuesta)).length, 1);
});

test('dos identidades de la misma persona (cookie A y cabecera B): rechaza si cualquiera ya voto', async () => {
  const p = navegador(ctx.base);
  const enc = await crearAnonima(p);
  const A = p.local;
  const B = (await navegador(ctx.base).identidad()).json.data.token;
  const op = enc.opciones[0].id_opcion;
  const ruta = `/api/encuestas/${enc.id_encuesta}/votar`;
  // vota con A; luego llega con cookie A y cabecera B (o al reves) y no puede votar de nuevo
  assert.equal((await p.pedir('POST', ruta, { cuerpo: { id_opcion: op } })).status, 201);
  let r = await p.pedir('POST', ruta, { cuerpo: { id_opcion: op }, token: B, cookie: A });
  assert.equal(r.json.error, 'ALREADY_VOTED');
  r = await p.pedir('POST', ruta, { cuerpo: { id_opcion: op }, token: A, cookie: B });
  assert.equal(r.json.error, 'ALREADY_VOTED');
  assert.equal((await votos(enc.id_encuesta)).length, 1);
  // caso inverso: voto con B; luego cookie A (nueva) + cabecera B
  const enc2 = await crearAnonima(navegador(ctx.base));
  const ruta2 = `/api/encuestas/${enc2.id_encuesta}/votar`;
  const op2 = enc2.opciones[0].id_opcion;
  assert.equal((await p.pedir('POST', ruta2, { cuerpo: { id_opcion: op2 }, token: B, cookie: B })).status, 201);
  r = await p.pedir('POST', ruta2, { cuerpo: { id_opcion: op2 }, token: B, cookie: A });
  assert.equal(r.json.error, 'ALREADY_VOTED');
  r = await p.pedir('POST', ruta2, { cuerpo: { id_opcion: op2 }, token: A, cookie: B });
  assert.equal(r.json.error, 'ALREADY_VOTED');
  assert.equal((await votos(enc2.id_encuesta)).length, 1);
});

test('dos identidades distintas votando a la vez (cookie A + cabecera B, varias veces): queda uno', async () => {
  const p = navegador(ctx.base);
  const enc = await crearAnonima(p);
  const A = p.local;
  const B = (await navegador(ctx.base).identidad()).json.data.token;
  const ruta = `/api/encuestas/${enc.id_encuesta}/votar`;
  const op = enc.opciones[0].id_opcion;
  const mezcla = [];
  for (let i = 0; i < 5; i++) {
    mezcla.push(p.pedir('POST', ruta, { cuerpo: { id_opcion: op }, token: A, cookie: A }));
    mezcla.push(p.pedir('POST', ruta, { cuerpo: { id_opcion: op }, token: B, cookie: A }));
  }
  const rs = await Promise.all(mezcla);
  assert.equal(rs.filter((r) => r.status === 201).length, 1, rs.map((r) => r.status).join());
  assert.equal((await votos(enc.id_encuesta)).length, 1);
});

test('borrar solo cookies o solo localStorage: se sigue frenando con la otra copia', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n);
  const op = enc.opciones[0].id_opcion;
  const ruta = `/api/encuestas/${enc.id_encuesta}/votar`;
  assert.equal((await n.pedir('POST', ruta, { cuerpo: { id_opcion: op } })).status, 201);
  // sin cookie (solo localStorage)
  let r = await n.pedir('POST', ruta, { cuerpo: { id_opcion: op }, cookie: null });
  assert.equal(r.json.error, 'ALREADY_VOTED');
  // sin localStorage (solo cookie): la identidad se recupera de la cookie y vuelve la misma
  const s = await n.pedir('GET', '/api/anonimo/sesion', { token: null });
  assert.equal(s.json.data.nueva, false);
  assert.equal(s.json.data.token, n.local);
  r = await n.pedir('POST', ruta, { cuerpo: { id_opcion: op }, token: s.json.data.token, cookie: n.cookie });
  assert.equal(r.json.error, 'ALREADY_VOTED');
});

test('borrar cookies Y localStorage: identidad nueva y puede votar de nuevo (limitado solo por IP)', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n);
  const ruta = `/api/encuestas/${enc.id_encuesta}/votar`;
  const op = enc.opciones[0].id_opcion;
  assert.equal((await n.pedir('POST', ruta, { cuerpo: { id_opcion: op } })).status, 201);
  const nuevo = navegador(ctx.base);
  await nuevo.identidad();
  assert.equal((await nuevo.pedir('POST', ruta, { cuerpo: { id_opcion: op } })).status, 201);
});

test('iniciar o cerrar sesion de Google no habilita un segundo voto en una encuesta sin cuenta', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n);
  const ruta = `/api/encuestas/${enc.id_encuesta}/votar${Q}`;
  const op = enc.opciones[0].id_opcion;
  assert.equal((await n.pedir('POST', ruta, { cuerpo: { id_opcion: op } })).status, 201);
  const r = await n.pedir('POST', ruta, { cuerpo: { id_opcion: op }, headers: conSesion('cuenta-1') });
  assert.equal(r.json.error, 'ALREADY_VOTED');
  const det = (await n.pedir('GET', `/api/encuestas/${enc.id_encuesta}${Q}`, { headers: conSesion('cuenta-1') })).json.data;
  assert.equal(det.ya_voto, true);
  // con sesion y sin votar antes en este navegador: cuenta como el navegador, no como la cuenta
  const otro = navegador(ctx.base);
  await otro.identidad();
  assert.equal((await otro.pedir('POST', ruta, { cuerpo: { id_opcion: op }, headers: conSesion('cuenta-1') })).status, 201);
  const ids = (await votos(enc.id_encuesta)).map((v) => v.id_usuario);
  assert.ok(ids.every((i) => i.startsWith('anon_')), 'no se guarda la cuenta');
});

test('Authorization invalido no impide VOTAR en una encuesta sin cuenta', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n);
  const ruta = `/api/encuestas/${enc.id_encuesta}/votar${Q}`;
  const r = await n.pedir('POST', ruta, { cuerpo: { id_opcion: enc.opciones[0].id_opcion }, headers: { Authorization: 'Bearer vencido' } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
});

test('sesion vencida segun el SSO al CREAR: 401 tambien pidiendo "anonima"; nada se crea a nombre del navegador', async () => {
  // Instancia propia: el limitador de intentos de token fallidos del paquete SSO bloquea la IP tras 3.
  const restaurar = silenciar();
  const l = await arrancar();
  try {
    const n = navegador(l.base);
    await n.identidad();
    const antes = (await l.db('encuesta').count('* as c').first()).c;
    for (const modo of ['anonima', 'google']) {
      const r = await n.pedir('POST', `/api/encuestas${Q}`, { cuerpo: cuerpoEncuesta({ modo }), headers: { Authorization: 'Bearer vencido' } });
      assert.equal(r.status, 401, modo);
    }
    assert.equal((await l.db('encuesta').count('* as c').first()).c, antes);
    // sin Authorization sigue pudiendo crear sin cuenta (reintento sin cuenta)
    assert.equal((await n.pedir('POST', `/api/encuestas${Q}`, { cuerpo: cuerpoEncuesta() })).status, 201);
  } finally {
    await l.cerrar();
    restaurar();
  }
});

test('permisos: otra persona no puede borrar ni editar opciones de una encuesta ajena', async () => {
  const dueno = navegador(ctx.base);
  const enc = await crearAnonima(dueno);
  const otro = navegador(ctx.base);
  await otro.identidad();
  const base = `/api/encuestas/${enc.id_encuesta}`;
  const opId = enc.opciones[0].id_opcion;
  let r = await otro.pedir('DELETE', base);
  assert.equal(r.status, 404); assert.equal(r.json.error, 'POLL_NOT_FOUND_OR_UNAUTHORIZED');
  r = await otro.pedir('PUT', `${base}/opciones/${opId}`, { cuerpo: { texto_opcion: 'hack' } });
  assert.ok([403, 404].includes(r.status), String(r.status));
  r = await otro.pedir('POST', `${base}/opciones`, { cuerpo: { texto_opcion: 'extra' } });
  assert.ok([403, 404].includes(r.status), String(r.status));
  r = await otro.pedir('DELETE', `${base}/opciones/${opId}`);
  assert.ok([403, 404].includes(r.status), String(r.status));
  // sin cabecera (solo cookie del dueño robada, p. ej. por un formulario oculto de otra web)
  r = await dueno.pedir('DELETE', base, { token: null });
  assert.equal(r.status, 403); assert.equal(r.json.error, 'ANON_REQUIRED');
  // una cuenta de Google tampoco
  r = await otro.pedir('DELETE', `${base}${Q}`, { headers: conSesion('cuenta-9') });
  assert.ok([403, 404].includes(r.status));
  const intacta = await ctx.db('encuesta').where({ id_encuesta: enc.id_encuesta }).first();
  assert.ok(intacta);
  assert.equal((await ctx.db('opcion_encuesta').where({ id_encuesta: enc.id_encuesta }).select('texto_opcion')).map((o) => o.texto_opcion).join(), 'Si,No');
  // el dueño si
  r = await dueno.pedir('DELETE', base);
  assert.equal(r.status, 200);
  assert.equal(await ctx.db('encuesta').where({ id_encuesta: enc.id_encuesta }).first(), undefined);
});

test('google: crear con sesion da modo google; votar exige sesion; un voto por cuenta; sin voto anonimo', async () => {
  const n = navegador(ctx.base);
  let r = await n.pedir('POST', `/api/encuestas${Q}`, { cuerpo: cuerpoEncuesta({ modo: undefined }), headers: conSesion('cuenta-1') });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.data.modo, 'google');
  const id = r.json.data.id_encuesta;
  const op = r.json.data.opciones[0].id_opcion;
  // sin sesion
  await n.identidad();
  r = await n.pedir('POST', `/api/encuestas/${id}/votar`, { cuerpo: { id_opcion: op } });
  assert.equal(r.status, 401);
  // sesion invalida
  r = await n.pedir('POST', `/api/encuestas/${id}/votar${Q}`, { cuerpo: { id_opcion: op }, headers: { Authorization: 'Bearer vencido' } });
  assert.equal(r.status, 401);
  // con sesion
  r = await n.pedir('POST', `/api/encuestas/${id}/votar${Q}`, { cuerpo: { id_opcion: op }, headers: conSesion('cuenta-2'), token: null });
  assert.equal(r.status, 201);
  r = await n.pedir('POST', `/api/encuestas/${id}/votar${Q}`, { cuerpo: { id_opcion: op }, headers: conSesion('cuenta-2') });
  assert.equal(r.json.error, 'ALREADY_VOTED');
  const det = (await n.pedir('GET', `/api/encuestas/${id}${Q}`, { headers: conSesion('cuenta-2') })).json.data;
  assert.equal(det.ya_voto, true);
  const dueno = (await n.pedir('GET', `/api/encuestas/${id}${Q}`, { headers: conSesion('cuenta-1') })).json.data;
  assert.equal(dueno.es_propietario, true);
  assert.equal(det.es_propietario, false);
  // la cuenta crea tambien una "anonima" y sigue siendo la dueña con cuenta
  r = await n.pedir('POST', `/api/encuestas${Q}`, { cuerpo: cuerpoEncuesta(), headers: conSesion('cuenta-1') });
  assert.equal(r.status, 201);
  assert.equal(r.json.data.modo, 'anonima');
  const mia = (await n.pedir('GET', `/api/encuestas/${r.json.data.id_encuesta}${Q}`, { headers: conSesion('cuenta-1') })).json.data;
  assert.equal(mia.es_propietario, true);
  // la cuenta ajena puede borrar la suya, otra no
  assert.equal((await n.pedir('DELETE', `/api/encuestas/${id}${Q}`, { headers: conSesion('cuenta-2') })).status, 404);
  assert.equal((await n.pedir('DELETE', `/api/encuestas/${id}${Q}`, { headers: conSesion('cuenta-1') })).status, 200);
});

test('listado: calcula ya_voto/puede_votar/es_propietario y expone modo', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n, { titulo: 'listado-xyz' });
  const lista = (await n.pedir('GET', '/api/encuestas?limit=100&search=listado-xyz')).json.data.encuestas;
  const e = lista.find((x) => x.id_encuesta === enc.id_encuesta);
  assert.ok(e);
  assert.equal(e.modo, 'anonima'); assert.equal(e.es_propietario, true);
  assert.equal(e.ya_voto, false); assert.equal(e.puede_votar, true);
  await n.pedir('POST', `/api/encuestas/${enc.id_encuesta}/votar`, { cuerpo: { id_opcion: enc.opciones[0].id_opcion } });
  const e2 = (await n.pedir('GET', '/api/encuestas?limit=100&search=listado-xyz')).json.data.encuestas.find((x) => x.id_encuesta === enc.id_encuesta);
  assert.equal(e2.ya_voto, true); assert.equal(e2.puede_votar, false);
});

test('ANON_DISABLED: no se crean identidades, encuestas ni votos; los resultados siguen visibles', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n);
  const guardado = process.env.ANON_ENABLED;
  process.env.ANON_ENABLED = 'false';
  try {
    const m = navegador(ctx.base);
    let r = await m.pedir('GET', '/api/anonimo/sesion');
    assert.equal(r.status, 403); assert.equal(r.json.error, 'ANON_DISABLED');
    r = await n.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta() });
    assert.equal(r.status, 403); assert.equal(r.json.error, 'ANON_DISABLED');
    r = await n.pedir('POST', `/api/encuestas/${enc.id_encuesta}/votar`, { cuerpo: { id_opcion: enc.opciones[0].id_opcion } });
    assert.equal(r.status, 403); assert.equal(r.json.error, 'ANON_DISABLED');
    const det = await n.pedir('GET', `/api/encuestas/${enc.id_encuesta}`);
    assert.equal(det.status, 200); assert.equal(det.json.data.puede_votar, false);
    assert.equal((await n.pedir('GET', `/api/encuestas/${enc.id_encuesta}/resultados`)).status, 200);
    // una identidad ya existente se recupera igual
    assert.equal((await n.pedir('GET', '/api/anonimo/sesion')).status, 200);
  } finally {
    process.env.ANON_ENABLED = guardado;
  }
});

test('cuerpo mayor a 100kb se rechaza con 413', async () => {
  const n = navegador(ctx.base);
  await n.identidad();
  const r = await n.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta({ descripcion: 'x'.repeat(150 * 1024) }) });
  assert.equal(r.status, 413);
});

test('CORS: X-Anon-Token permitido en el preflight', async () => {
  const r = await fetch(ctx.base + '/api/encuestas', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5177', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-anon-token,content-type' } });
  assert.match(r.headers.get('access-control-allow-headers').toLowerCase(), /x-anon-token/);
  assert.equal(r.headers.get('access-control-allow-credentials'), 'true');
});

test('limites por IP: identidad, crear y votar devuelven 429 al pasar el cupo (aunque se renueven cookie y token)', async () => {
  const restaurar = silenciar();
  const l = await arrancar({ ANON_IDENTITY_LIMIT: '3', ANON_CREATE_LIMIT: '2', ANON_VOTE_POLL_LIMIT: '2', ANON_VOTE_TOTAL_LIMIT: '3' });
  try {
    // identidades nuevas: 3 pasan, la 4 no
    const navs = [];
    for (let i = 0; i < 3; i++) { const n = navegador(l.base); assert.equal((await n.identidad()).status, 200); navs.push(n); }
    const r4 = await navegador(l.base).identidad();
    assert.equal(r4.status, 429); assert.equal(r4.json.error, 'ANON_IDENTITY_RATE_LIMIT');
    assert.ok(r4.headers.get('retry-after'));
    // recuperar una existente no cuenta
    assert.equal((await navs[0].identidad()).status, 200);
    // crear: 2 si, la 3 no
    const a = navs[0];
    const ids = [];
    for (let i = 0; i < 2; i++) {
      const r = await a.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta() });
      assert.equal(r.status, 201); ids.push(r.json.data);
    }
    let r = await a.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta() });
    assert.equal(r.status, 429); assert.equal(r.json.error, 'ANON_CREATE_RATE_LIMIT');
    // una creacion invalida (400) no consume cupo, pero ya no queda: sigue 429 antes de validar
    // votos: 2 por encuesta; el total es 3
    const e = ids[0];
    const v = (n, enc) => n.pedir('POST', `/api/encuestas/${enc.id_encuesta}/votar`, { cuerpo: { id_opcion: enc.opciones[0].id_opcion } });
    assert.equal((await v(navs[0], e)).status, 201);
    assert.equal((await v(navs[1], e)).status, 201);
    r = await v(navs[2], e);
    assert.equal(r.status, 429); assert.equal(r.json.error, 'ANON_VOTE_RATE_LIMIT');
    assert.equal((await v(navs[0], ids[1])).status, 201);
    r = await v(navs[1], ids[1]);
    assert.equal(r.status, 429, 'total por IP');
    // los repetidos (ALREADY_VOTED) devuelven el cupo
    assert.equal((await v(navs[0], ids[1])).status, 429);
  } finally {
    await l.cerrar();
    restaurar();
  }
});

test('limites: no dependen del token ni de Authorization (clave solo por IP)', async () => {
  const restaurar = silenciar();
  const l = await arrancar({ ANON_CREATE_LIMIT: '1' });
  try {
    const n = navegador(l.base);
    await n.identidad();
    assert.equal((await n.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta() })).status, 201);
    const otro = navegador(l.base);
    await otro.identidad();
    const r = await otro.pedir('POST', '/api/encuestas', { cuerpo: cuerpoEncuesta() });
    assert.equal(r.status, 429);
  } finally {
    await l.cerrar();
    restaurar();
  }
});

test('listado: el total cuenta encuestas (no votos) y respeta la búsqueda', async () => {
  const n = navegador(ctx.base);
  const a = await crearAnonima(n, { titulo: 'paginar-qwz uno' });
  await crearAnonima(n, { titulo: 'paginar-qwz dos' });
  await crearAnonima(n, { titulo: 'otra', descripcion: 'paginar-qwz en descripcion' });
  for (const nav of [n, navegador(ctx.base)]) {
    if (!nav.local) await nav.identidad();
    assert.equal((await nav.pedir('POST', `/api/encuestas/${a.id_encuesta}/votar`, { cuerpo: { id_opcion: a.opciones[0].id_opcion } })).status, 201);
  }
  const r = await n.pedir('GET', '/api/encuestas?limit=2&search=paginar-qwz');
  assert.equal(r.json.data.pagination.total, 3);
  assert.equal(r.json.data.pagination.pages, 2);
  assert.equal(r.json.data.encuestas.length, 2);
  const nada = await n.pedir('GET', '/api/encuestas?search=no-existe-qwz');
  assert.equal(nada.json.data.pagination.total, 0);
});

test('resumen de usuario: cuenta las encuestas y votos de la cuenta con sesion', async () => {
  const n = navegador(ctx.base);
  const headers = conSesion('resumen-1');
  const c = await n.pedir('POST', `/api/encuestas${Q}`, { cuerpo: cuerpoEncuesta({ modo: 'google' }), headers });
  assert.equal(c.status, 201, JSON.stringify(c.json));
  const v = await n.pedir('POST', `/api/encuestas/${c.json.data.id_encuesta}/votar${Q}`, { cuerpo: { id_opcion: c.json.data.opciones[0].id_opcion }, headers });
  assert.equal(v.status, 201, JSON.stringify(v.json));
  const r = await n.pedir('GET', `/api/estadisticas/usuario/resumen${Q}`, { headers });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(r.json.data.resumen, { encuestas_creadas: 1, votos_realizados: 1 });
});

test('opciones: no se borra una con votos; resultado_preliminar se recalcula con porcentaje numérico', async () => {
  const n = navegador(ctx.base);
  const enc = await crearAnonima(n, { opciones: [{ texto_opcion: 'A' }, { texto_opcion: 'B' }, { texto_opcion: 'C' }] });
  const [a, b] = enc.opciones.map((o) => o.id_opcion);
  const base = `/api/encuestas/${enc.id_encuesta}`;
  assert.equal((await n.pedir('POST', `${base}/votar`, { cuerpo: { id_opcion: a } })).status, 201);
  const guardado = async () => {
    const { resultado_preliminar: r } = await ctx.db('encuesta').where({ id_encuesta: enc.id_encuesta }).first();
    return typeof r === 'string' ? JSON.parse(r) : r;
  };
  let r = await n.pedir('DELETE', `${base}/opciones/${a}`);
  assert.equal(r.status, 400); assert.equal(r.json.error, 'OPTION_HAS_VOTES');
  assert.equal((await votos(enc.id_encuesta)).length, 1);
  r = await n.pedir('DELETE', `${base}/opciones/${b}`);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.ok(!(b in await guardado()));
  r = await n.pedir('POST', `${base}/opciones`, { cuerpo: { texto_opcion: 'D' } });
  assert.equal(r.status, 201);
  assert.equal((await guardado())[r.json.data.id_opcion].texto, 'D');
  r = await n.pedir('PUT', `${base}/opciones/${a}`, { cuerpo: { texto_opcion: 'A2' } });
  assert.equal(r.status, 400); assert.equal(r.json.error, 'OPTION_HAS_VOTES');
  assert.equal((await guardado())[a].texto, 'A');
  r = await n.pedir('PUT', `${base}/opciones/${a}`, { cuerpo: { texto_opcion: 'A', color: '#000000' } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.strictEqual((await guardado())[a].porcentaje, 100);
  for (const ruta of [`${base}/opciones`, '/api/estadisticas' + `/encuesta/${enc.id_encuesta}/detalladas`]) {
    const j = (await n.pedir('GET', ruta)).json.data;
    const lista = j.opciones || j.estadisticas.opciones;
    assert.ok(lista.every((o) => typeof o.porcentaje === 'number'), ruta);
  }
});

test('opciones: voto y borrado simultaneos nunca pierden un voto', async () => {
  for (let i = 0; i < 8; i++) {
    const n = navegador(ctx.base);
    const enc = await crearAnonima(n, { opciones: [{ texto_opcion: 'A' }, { texto_opcion: 'B' }, { texto_opcion: 'C' }] });
    const op = enc.opciones[0].id_opcion;
    const base = `/api/encuestas/${enc.id_encuesta}`;
    const [v, d] = await Promise.all([
      n.pedir('POST', `${base}/votar`, { cuerpo: { id_opcion: op } }),
      n.pedir('DELETE', `${base}/opciones/${op}`)
    ]);
    if (v.status === 201) {
      assert.equal(d.json.error, 'OPTION_HAS_VOTES');
      assert.equal((await votos(enc.id_encuesta)).length, 1);
    } else {
      assert.equal(v.status, 404, JSON.stringify(v.json));
      assert.equal(d.status, 200);
    }
  }
});

test('crear con cuenta exige al menos 2 opciones, sin máximo; fecha y descripcion siguen opcionales', async () => {
  const n = navegador(ctx.base);
  const headers = conSesion('opciones-1');
  const crear = (extra) => n.pedir('POST', `/api/encuestas${Q}`, { cuerpo: { titulo: 'Con cuenta', modo: 'google', ...extra }, headers });
  const opc = (k) => Array.from({ length: k }, (_, i) => ({ texto_opcion: `o${i}` }));
  for (const extra of [{}, { opciones: [] }, { opciones: opc(1) }]) {
    assert.equal((await crear(extra)).status, 400, JSON.stringify(extra));
  }
  assert.equal((await crear({ opciones: opc(2) })).status, 201);
  assert.equal((await crear({ opciones: opc(60) })).status, 201);
});

test('health informa la version de package.json', async () => {
  const r = await fetch(ctx.base + '/health');
  assert.equal((await r.json()).version, require('../package.json').version);
});

test('las pruebas no escribieron en public/graficos', () => {
  assert.equal(listarGraficos(), graficosAntes);
});
