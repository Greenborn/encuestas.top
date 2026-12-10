'use strict';
// Encuestas privadas. Mismas condiciones que integracion.test.js (TEST_DB_*).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const E = require('./helpers/entorno');

const conf = E.configDbDePrueba();
if (!conf.ok) {
  test('privadas omitidas: sin TEST_DB_*', { skip: conf.motivo }, () => {});
  return;
}
E.exigirBaseSegura(conf.cfg);

test('privadas: fuera del listado; resultados solo para quien votó y quien la creó', async (t) => {
  const sso = E.crearSsoFalso();
  const url = await sso.iniciar();
  const { app, db } = E.cargarApp({
    DB_HOST: conf.cfg.host, DB_PORT: String(conf.cfg.port), DB_USER: conf.cfg.user,
    DB_PASSWORD: conf.cfg.password, DB_NAME: conf.cfg.database, URL_AUTH_SERVICE: url, SSO_SERVICE_URL: url
  });
  await db.migrate.latest({ directory: require('path').join(E.SRC, 'database', 'migrations') });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  t.after(async () => { server.close(); await db.destroy(); await sso.cerrar(); });

  const pedir = async (metodo, ruta, { cuerpo, usuario, headers = {} } = {}) => {
    const h = { 'Content-Type': 'application/json', ...headers };
    if (usuario) h.Authorization = `Bearer ok:${usuario}`;
    const r = await fetch(`${base}${ruta}${ruta.includes('?') ? '&' : '?'}unique_id=u1`, { method: metodo, headers: h, body: cuerpo && JSON.stringify(cuerpo) });
    return { status: r.status, json: await r.json(), cookies: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
  };
  const crear = async (extra) => {
    const r = await pedir('POST', '/encuestas', { usuario: 'duenio', cuerpo: {
      titulo: `Privada ${Date.now()}`, descripcion: 'd', privada: true,
      fecha_finalizacion: new Date(Date.now() + 86400000).toISOString(),
      opciones: [{ texto_opcion: 'Si' }, { texto_opcion: 'No' }], ...extra
    } });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return { id: r.json.data.id_encuesta, titulo: r.json.data.titulo, opcion: r.json.data.opciones[0].id_opcion };
  };

  // visitante: opciones de pedir() con la identidad de quien consulta
  const comprobar = async (e, visitante, ve) => {
    const det = (await pedir('GET', `/encuestas/${e.id}`, visitante)).json.data;
    assert.equal(det.resultados_ocultos, !ve);
    assert.equal(det.resultado_preliminar === null, !ve);
    assert.equal('votos' in det.opciones[0], ve);
    const ops = (await pedir('GET', `/encuestas/${e.id}/opciones`, visitante)).json.data;
    assert.equal('votos' in ops.opciones[0], ve);
    assert.equal((await pedir('GET', `/encuestas/${e.id}/resultados`, visitante)).status, ve ? 200 : 403);
    assert.equal((await pedir('GET', `/estadisticas/encuesta/${e.id}/detalladas`, visitante)).status, ve ? 200 : 403);
  };

  // Con Google
  const g = await crear({ modo: 'google' });
  await comprobar(g, {}, false);
  await comprobar(g, { usuario: 'otro' }, false);
  await comprobar(g, { usuario: 'duenio' }, true);
  assert.equal((await pedir('POST', `/encuestas/${g.id}/votar`, { usuario: 'otro', cuerpo: { id_opcion: g.opcion } })).status, 201);
  await comprobar(g, { usuario: 'otro' }, true);

  // Sin cuenta
  const a = await crear({ modo: 'anonima' });
  const token = (await pedir('GET', '/anonimo/sesion')).json.data.token;
  const anon = { headers: { 'X-Anon-Token': token } };
  await comprobar(a, anon, false);
  assert.equal((await pedir('POST', `/encuestas/${a.id}/votar`, { ...anon, cuerpo: { id_opcion: a.opcion } })).status, 201);
  await comprobar(a, anon, true);
  await comprobar(a, {}, false);

  // Por invitación: la cookie fijada al votar alcanza sin el enlace
  const i = await crear({ modo: 'invitacion', cantidad_invitaciones: 2 });
  const [{ codigo }] = (await pedir('GET', `/encuestas/${i.id}/invitaciones`, { usuario: 'duenio' })).json.data.invitaciones;
  await comprobar(i, { headers: { 'X-Invitacion': codigo } }, false);
  const voto = await pedir('POST', `/encuestas/${i.id}/votar`, { cuerpo: { id_opcion: i.opcion, invitacion: codigo } });
  assert.equal(voto.status, 201);
  await comprobar(i, { headers: { 'X-Invitacion': codigo } }, true);
  await comprobar(i, { headers: { Cookie: voto.cookies } }, true);
  await comprobar(i, {}, false);

  // Listados
  const ids = async (ruta, o) => (await pedir('GET', ruta, o)).json.data.encuestas.map((e) => e.id_encuesta);
  const publico = await ids('/encuestas?limit=100', { usuario: 'duenio' });
  const mias = await ids('/encuestas?limit=100&mias=1', { usuario: 'duenio' });
  for (const e of [g, a, i]) {
    assert.ok(!publico.includes(e.id));
    assert.ok(mias.includes(e.id));
    assert.deepEqual(await ids(`/encuestas?search=${encodeURIComponent(e.titulo)}`, {}).then((l) => l.filter((x) => x === e.id)), []);
  }
  const gen = (await pedir('GET', '/estadisticas/generales')).json.data;
  for (const e of [...gen.encuestas_populares, ...gen.encuestas_recientes]) {
    assert.ok(![g.id, a.id, i.id].includes(e.id_encuesta));
  }
});
