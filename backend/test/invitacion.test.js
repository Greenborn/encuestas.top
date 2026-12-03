'use strict';
// Encuestas por invitación. Mismas condiciones que integracion.test.js (TEST_DB_*).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const E = require('./helpers/entorno');

const conf = E.configDbDePrueba();
if (!conf.ok) {
  test('invitaciones omitidas: sin TEST_DB_*', { skip: conf.motivo }, () => {});
  return;
}
E.exigirBaseSegura(conf.cfg);

test('por invitación: códigos de un solo uso, solo el dueño los ve, Google opcional', async (t) => {
  const sso = E.crearSsoFalso();
  const url = await sso.iniciar();
  const { app, db } = E.cargarApp({
    DB_HOST: conf.cfg.host, DB_PORT: String(conf.cfg.port), DB_USER: conf.cfg.user,
    DB_PASSWORD: conf.cfg.password, DB_NAME: conf.cfg.database, URL_AUTH_SERVICE: url, SSO_SERVICE_URL: url
  });
  await db.migrate.latest({ directory: require('path').join(E.SRC, 'database', 'migrations') });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/api/encuestas`;
  t.after(async () => { server.close(); await db.destroy(); await sso.cerrar(); });

  const pedir = async (metodo, ruta, { cuerpo, usuario, headers = {} } = {}) => {
    const h = { 'Content-Type': 'application/json', ...headers };
    if (usuario) h.Authorization = `Bearer ok:${usuario}`;
    const r = await fetch(`${base}${ruta}?unique_id=u1`, { method: metodo, headers: h, body: cuerpo && JSON.stringify(cuerpo) });
    return { status: r.status, json: await r.json() };
  };
  const nueva = (extra) => ({
    titulo: 'Invitados', descripcion: 'd', modo: 'invitacion', cantidad_invitaciones: 3,
    opciones: [{ texto_opcion: 'Si' }, { texto_opcion: 'No' }], ...extra
  });
  const crear = async (extra) => {
    const r = await pedir('POST', '', { cuerpo: nueva(extra), usuario: 'duenio' });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const id = r.json.data.id_encuesta;
    const inv = await pedir('GET', `/${id}/invitaciones`, { usuario: 'duenio' });
    const det = await pedir('GET', `/${id}`);
    return { id, codigos: inv.json.data.invitaciones.map((i) => i.codigo), opcion: det.json.data.opciones[0].id_opcion };
  };
  const votar = (e, codigo, usuario) => pedir('POST', `/${e.id}/votar`, { cuerpo: { id_opcion: e.opcion, invitacion: codigo }, usuario });

  assert.equal((await pedir('POST', '', { cuerpo: nueva({ cantidad_invitaciones: 1 }), usuario: 'duenio' })).status, 400);

  const e = await crear();
  assert.equal(new Set(e.codigos).size, 3);
  assert.equal((await pedir('GET', `/${e.id}/invitaciones`, { usuario: 'otro' })).status, 404);
  assert.equal((await pedir('GET', `/${e.id}/invitaciones`)).status, 401);
  assert.equal((await votar(e, 'f'.repeat(32))).json.error, 'INVITATION_INVALID');
  assert.equal((await votar(e, undefined)).status, 403);
  const simultaneos = await Promise.all(Array.from({ length: 5 }, () => votar(e, e.codigos[0])));
  assert.equal(simultaneos.filter((r) => r.status === 201).length, 1);
  assert.equal((await votar(e, e.codigos[1])).status, 201);
  const usado = await pedir('GET', `/${e.id}`, { headers: { 'X-Invitacion': e.codigos[0] } });
  assert.equal(usado.json.data.ya_voto, true);
  const libre = await pedir('GET', `/${e.id}`, { headers: { 'X-Invitacion': e.codigos[2] } });
  assert.equal(libre.json.data.puede_votar, true);
  const lista = await pedir('GET', `/${e.id}/invitaciones`, { usuario: 'duenio' });
  assert.deepEqual(lista.json.data.invitaciones.map((i) => i.usada), [true, true, false]);

  const g = await crear({ requiere_google: true });
  assert.equal((await votar(g, g.codigos[0])).status, 401);
  assert.equal((await votar(g, g.codigos[0], 'ana')).status, 201);
  assert.equal((await votar(g, g.codigos[1], 'ana')).json.error, 'ALREADY_VOTED');
  assert.equal((await votar(g, g.codigos[1], 'beto')).status, 201);
  assert.equal((await votar(g, g.codigos[0], 'caro')).json.error, 'ALREADY_VOTED');
});
