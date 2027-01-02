'use strict';
// Opciones aportadas por usuarios registrados. Requiere TEST_DB_* (ver integracion.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const E = require('./helpers/entorno');

const conf = E.configDbDePrueba();
if (!conf.ok) {
  test('aportes omitidos: sin TEST_DB_*', { skip: conf.motivo }, () => {});
  return;
}
E.exigirBaseSegura(conf.cfg);

const sso = E.crearSsoFalso();
const ACEPTA = '2026-12-28';
let server, db, base;

async function pedir(metodo, ruta, { usuario, cuerpo, headers: extra } = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  if (usuario) headers.Authorization = `Bearer ok:${usuario}`;
  // Para proponer hace falta un apodo; las cuentas "sinapodo..." simulan no haberlo elegido
  if (usuario && !usuario.startsWith('sinapodo') && metodo === 'POST' && ruta.endsWith('/aportes')) {
    await db('usuario').insert({ id_usuario: usuario, apodo: `Apodo ${usuario}` }).onConflict('id_usuario').merge(['apodo']);
  }
  const r = await fetch(`${base}${ruta}${ruta.includes('?') ? '&' : '?'}unique_id=u1`, { method: metodo, headers, body: cuerpo && JSON.stringify(cuerpo) });
  return { status: r.status, json: await r.json().catch(() => null) };
}
// Máximo 5 encuestas por hora y cuenta: cada tanda de pruebas usa su creador
const crear = async (extra = {}, usuario = 'duenio') => (await pedir('POST', '/api/encuestas', {
  usuario,
  cuerpo: { titulo: 'Con aportes', opciones_abiertas: true, opciones: [{ texto_opcion: 'Sí' }, { texto_opcion: 'No' }], ...extra }
})).json.data.id_encuesta;
const aportar = (id, usuario, texto_opcion, extra = {}) => pedir('POST', `/api/encuestas/${id}/aportes`, {
  usuario, cuerpo: { texto_opcion, acepta_reglamento: ACEPTA }, ...extra
});
const resolver = (id, propuesta, accion, usuario = 'duenio', cuerpo) => pedir('PUT', `/api/encuestas/${id}/aportes/${propuesta}/${accion}`, { usuario, cuerpo });
const pendientes = (id) => db('opcion_propuesta').where({ id_encuesta: id, estado: 'pendiente' }).orderBy('id');
const opciones = (id) => db('opcion_encuesta').where({ id_encuesta: id }).orderBy('id_opcion');
const detalle = async (id, usuario) => (await pedir('GET', `/api/encuestas/${id}`, { usuario })).json.data;

test.before(async () => {
  const url = await sso.iniciar();
  const cargada = E.cargarApp({
    DB_HOST: conf.cfg.host, DB_PORT: String(conf.cfg.port), DB_USER: conf.cfg.user,
    DB_PASSWORD: conf.cfg.password, DB_NAME: conf.cfg.database, URL_AUTH_SERVICE: url, SSO_SERVICE_URL: url,
    APORTES_LIMIT: '30'
  });
  db = cargada.db;
  await db.migrate.latest({ directory: path.join(E.SRC, 'database', 'migrations') });
  await db.raw('SET FOREIGN_KEY_CHECKS=0');
  for (const t of ['opcion_propuesta', 'aceptacion_reglamento', 'sancion', 'registro_legal',
    'voto_encuesta', 'invitacion', 'opcion_encuesta', 'encuesta', 'usuario']) await db(t).del();
  await db.raw('SET FOREIGN_KEY_CHECKS=1');
  await db('registro_ancla').update({ hash: '0'.repeat(64) });
  server = http.createServer(cargada.app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((r) => server.close(r));
  await db.destroy();
  await sso.cerrar();
});

test('desactivado por defecto; solo el creador lo cambia', async () => {
  const id = await crear({ opciones_abiertas: undefined });
  assert.equal((await aportar(id, 'ana', 'Tal vez')).json.error, 'CONTRIBUTIONS_DISABLED');
  assert.equal((await detalle(id, 'ana')).aporte, null);
  const ruta = `/api/encuestas/${id}/aportes/configuracion`;
  const cuerpo = { opciones_abiertas: true };
  assert.equal((await pedir('PUT', ruta, { cuerpo })).status, 401);
  assert.equal((await pedir('PUT', ruta, { usuario: 'ana', cuerpo })).status, 404);
  assert.equal((await pedir('PUT', ruta, { usuario: 'duenio', cuerpo: { opciones_abiertas: 'si' } })).status, 400);
  assert.equal((await pedir('PUT', ruta, { usuario: 'duenio', cuerpo })).status, 200);
  assert.equal((await aportar(id, 'ana', 'Tal vez')).status, 201);
});

test('exige cuenta, nombre, reglamento, no estar suspendido y no ser el creador', async () => {
  const id = await crear();
  assert.equal((await aportar(id, undefined, 'Otra')).status, 401);
  assert.equal((await aportar(id, 'duenio', 'Otra')).json.error, 'OWNER_CANNOT_CONTRIBUTE');
  assert.equal((await aportar(id, 'sinapodo1', 'Otra')).json.error, 'NICKNAME_REQUIRED');
  assert.equal((await pedir('POST', `/api/encuestas/${id}/aportes`, { usuario: 'nuevo', cuerpo: { texto_opcion: 'Otra' } })).json.error, 'RULES_NOT_ACCEPTED');
  await db('sancion').insert({ id_usuario: 'malo', motivo: 'spam' });
  assert.equal((await aportar(id, 'malo', 'Otra')).json.error, 'CONTRIBUTIONS_SUSPENDED');
  // La ruta del creador sigue cerrada para los demás
  assert.equal((await pedir('POST', `/api/encuestas/${id}/opciones`, { usuario: 'ana', cuerpo: { texto_opcion: 'Otra' } })).status, 404);
  assert.equal((await detalle(id, 'duenio')).opciones.length, 2);
});

test('valida el texto: vacío, largo y duplicados', async () => {
  const id = await crear();
  for (const texto of ['', '   ', 'x'.repeat(256), 5]) {
    assert.equal((await aportar(id, 'ana', texto)).json.error, 'INVALID_OPTION');
  }
  assert.equal((await aportar(id, 'ana', '  si ')).json.error, 'DUPLICATE_OPTION');
  const r = await aportar(id, 'ana', '  Tal    vez ');
  assert.equal(r.status, 201);
  assert.deepEqual(r.json.data, { texto_opcion: 'Tal vez', estado: 'pendiente' });
});

test('una propuesta por cuenta, aun simultáneas o rechazada', async () => {
  const id = await crear({}, 'duenio5');
  const rs = await Promise.all(Array.from({ length: 5 }, (_, i) => aportar(id, 'ana', `Intento ${i}`)));
  assert.equal(rs.filter((r) => r.status === 201).length, 1);
  assert.ok(rs.filter((r) => r.status !== 201).every((r) => r.json.error === 'ALREADY_CONTRIBUTED'));
  const [p] = await pendientes(id);
  assert.equal((await resolver(id, p.id, 'rechazar', 'duenio5')).status, 200);
  assert.equal((await aportar(id, 'ana', 'Insisto')).json.error, 'ALREADY_CONTRIBUTED');
  assert.equal((await detalle(id, 'ana')).aporte.propia.estado, 'rechazada');
  assert.equal((await resolver(id, p.id, 'aprobar', 'duenio5')).json.error, 'PROPOSAL_NOT_FOUND');
  assert.equal((await opciones(id)).length, 2);
});

test('pendiente no existe para nadie: ni listado, ni opciones, ni resultados, ni votos', async () => {
  const id = await crear({}, 'duenio4');
  await aportar(id, 'ana', 'Secreta');
  const [p] = await pendientes(id);
  for (const ruta of [`/api/encuestas/${id}`, `/api/encuestas/${id}/opciones`, `/api/encuestas/${id}/resultados`,
    `/api/estadisticas/encuesta/${id}/detalladas`, '/api/encuestas?limit=50']) {
    const r = await pedir('GET', ruta, { usuario: 'beto' });
    assert.equal(r.status, 200, ruta);
    assert.ok(!JSON.stringify(r.json).includes('Secreta'), ruta);
  }
  assert.equal((await opciones(id)).length, 2);
  // El id de la propuesta no sirve para votar
  const ids = (await opciones(id)).map((o) => o.id_opcion);
  const falso = ids.includes(p.id) ? 999999 : p.id;
  assert.equal((await pedir('POST', `/api/encuestas/${id}/votar`, { usuario: 'beto', cuerpo: { id_opcion: falso } })).status, 404);
});

test('solo el creador aprueba, edita o rechaza; sin máximo de opciones', async () => {
  const id = await crear({ opciones: Array.from({ length: 12 }, (_, i) => ({ texto_opcion: `o${i}` })) }, 'duenio3');
  await aportar(id, 'ana', 'Primera');
  await aportar(id, 'beto', 'Segunda');
  await aportar(id, 'caro', 'Tercera');
  const [a, b, c] = await pendientes(id);
  for (const accion of ['aprobar', 'rechazar']) {
    assert.equal((await resolver(id, a.id, accion, 'ana')).status, 404);
    assert.equal((await resolver(id, a.id, accion, null)).status, 401);
  }
  assert.equal((await detalle(id, 'duenio3')).aportes_pendientes.length, 3);
  for (const usuario of ['ana', undefined]) assert.equal((await detalle(id, usuario)).aportes_pendientes, undefined);
  const mias = async () => (await pedir('GET', '/api/encuestas?mias=1&limit=50', { usuario: 'duenio3' })).json.data.encuestas
    .find((e) => e.id_encuesta === id).aportes_pendientes;
  assert.equal(await mias(), 3);

  assert.equal((await resolver(id, a.id, 'aprobar', 'duenio3')).status, 200);
  assert.equal((await resolver(id, b.id, 'aprobar', 'duenio3', { texto_opcion: 'primera' })).json.error, 'DUPLICATE_OPTION');
  assert.equal((await resolver(id, b.id, 'aprobar', 'duenio3', { texto_opcion: ' ' })).json.error, 'INVALID_OPTION');
  assert.equal((await resolver(id, b.id, 'aprobar', 'duenio3', { texto_opcion: 'Editada' })).json.data.texto_opcion, 'Editada');
  assert.equal((await resolver(id, c.id, 'rechazar', 'duenio3')).status, 200);
  const finales = await opciones(id);
  assert.deepEqual(finales.slice(12).map((o) => o.texto_opcion), ['Primera', 'Editada']);
  assert.equal(new Set(finales.slice(12).map((o) => o.color)).size, 2);
  assert.equal(await mias(), 0);
  assert.equal((await pedir('POST', `/api/encuestas/${id}/votar`, { usuario: 'ana', cuerpo: { id_opcion: finales[13].id_opcion } })).status, 201);
  assert.ok(await db('registro_legal').where({ evento: 'opcion_aprobada', id_encuesta: id }).first());
});

test('encuestas cerradas o retiradas no admiten aportes', async () => {
  const cerrada = await crear({}, 'duenio2');
  await db('encuesta').where({ id_encuesta: cerrada }).update({ fecha_finalizacion: new Date(Date.now() - 60000) });
  assert.equal((await aportar(cerrada, 'ana', 'Tarde')).json.error, 'POLL_FINISHED');
  // Propuesta previa al cierre: ya no se puede aprobar
  const [p] = await db('opcion_propuesta').insert({ id_encuesta: cerrada, id_usuario: 'beto', texto_opcion: 'Previa' });
  assert.equal((await resolver(cerrada, p, 'aprobar', 'duenio2')).json.error, 'POLL_FINISHED');
  const retirada = await crear({}, 'duenio2');
  await db('encuesta').where({ id_encuesta: retirada }).update({ retirada: true });
  assert.equal((await aportar(retirada, 'ana', 'Otra')).status, 410);
});

test('por invitación solo aporta quien tiene un código', async () => {
  const id = await crear({ modo: 'invitacion', cantidad_invitaciones: 2 }, 'duenio2');
  assert.equal((await aportar(id, 'ana', 'Otra')).json.error, 'INVITATION_REQUIRED');
  const { codigo } = await db('invitacion').where({ id_encuesta: id }).first();
  assert.equal((await aportar(id, 'ana', 'Otra', { headers: { 'X-Invitacion': codigo } })).status, 201);
});

test('creador sin cuenta: recibe el aviso con su identidad anónima', async () => {
  const token = (await pedir('GET', '/api/anonimo/sesion')).json.data.token;
  const anon = { 'X-Anon-Token': token };
  const creada = await pedir('POST', '/api/encuestas', {
    headers: anon,
    cuerpo: {
      titulo: 'Anónima', opciones_abiertas: true, fecha_finalizacion: new Date(Date.now() + 86400000).toISOString(),
      opciones: [{ texto_opcion: 'A' }, { texto_opcion: 'B' }]
    }
  });
  const id = creada.json.data.id_encuesta;
  await aportar(id, 'ana', 'C');
  const [p] = await pendientes(id);
  const d = (await pedir('GET', `/api/encuestas/${id}`, { headers: anon })).json.data;
  assert.equal(d.aportes_pendientes.length, 1);
  assert.equal((await pedir('PUT', `/api/encuestas/${id}/aportes/${p.id}/aprobar`, { headers: anon })).status, 200);
});
