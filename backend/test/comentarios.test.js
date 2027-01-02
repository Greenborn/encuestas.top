'use strict';
// Comentarios, moderación y registro legal. Requiere TEST_DB_* (ver integracion.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const E = require('./helpers/entorno');

const conf = E.configDbDePrueba();
if (!conf.ok) {
  test('comentarios omitidos: sin TEST_DB_*', { skip: conf.motivo }, () => {});
  return;
}
E.exigirBaseSegura(conf.cfg);

const sso = E.crearSsoFalso();
let server, db, base, envHijo;

async function pedir(metodo, ruta, { usuario, cuerpo } = {}) {
  // Para publicar hace falta un apodo; las cuentas "sinapodo..." simulan no haberlo elegido
  if (usuario && !usuario.startsWith('sinapodo') && metodo === 'POST' && ruta.endsWith('/comentarios')) {
    await db('usuario').insert({ id_usuario: usuario, apodo: `Apodo ${usuario}` }).onConflict('id_usuario').merge(['apodo']);
  }
  const headers = { 'Content-Type': 'application/json' };
  if (usuario) headers.Authorization = `Bearer ok:${usuario}`;
  const r = await fetch(`${base}${ruta}?unique_id=u1`, { method: metodo, headers, body: cuerpo && JSON.stringify(cuerpo) });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const admin = (...args) => execFileSync(process.execPath, [path.join(E.RAIZ, 'scripts', 'admin.js'), ...args], { env: envHijo, encoding: 'utf8' });
const crear = async (comentarios) => (await pedir('POST', '/api/encuestas', {
  usuario: 'duenio',
  cuerpo: { titulo: 'Con comentarios', comentarios, opciones: [{ texto_opcion: 'Si' }, { texto_opcion: 'No' }] }
})).json.data.id_encuesta;

test.before(async () => {
  const url = await sso.iniciar();
  const env = {
    DB_HOST: conf.cfg.host, DB_PORT: String(conf.cfg.port), DB_USER: conf.cfg.user,
    DB_PASSWORD: conf.cfg.password, DB_NAME: conf.cfg.database, URL_AUTH_SERVICE: url, SSO_SERVICE_URL: url
  };
  const cargada = E.cargarApp(env);
  db = cargada.db;
  envHijo = { ...process.env };
  await db.migrate.latest({ directory: path.join(E.SRC, 'database', 'migrations') });
  await db.raw('SET FOREIGN_KEY_CHECKS=0');
  for (const t of ['comentario', 'denuncia', 'aceptacion_reglamento', 'sancion', 'administrador', 'registro_legal',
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

test('comentar exige cuenta, reglamento, nombre y que la encuesta lo permita', async () => {
  const sinComentarios = await crear(undefined);
  const id = await crear('publicos');
  const cuerpo = { texto: 'Hola', acepta_reglamento: '2026-12-28' };
  assert.equal((await pedir('POST', `/api/encuestas/${id}/comentarios`, { cuerpo })).status, 401);
  assert.equal((await pedir('POST', `/api/encuestas/${sinComentarios}/comentarios`, { usuario: 'ana', cuerpo })).json.error, 'COMMENTS_DISABLED');
  assert.equal((await pedir('POST', `/api/encuestas/${id}/comentarios`, { usuario: 'ana', cuerpo: { texto: 'Hola' } })).json.error, 'RULES_NOT_ACCEPTED');
  assert.equal((await pedir('POST', `/api/encuestas/${id}/comentarios`, { usuario: 'sinapodo1', cuerpo })).json.error, 'NICKNAME_REQUIRED');
  assert.equal((await pedir('POST', `/api/encuestas/${id}/comentarios`, { usuario: 'ana', cuerpo })).status, 201);
  // Ya aceptado: no se vuelve a pedir
  assert.equal((await pedir('POST', `/api/encuestas/${id}/comentarios`, { usuario: 'ana', cuerpo: { texto: 'Otra vez' } })).status, 201);

  // El front usa esta marca para pedir los datos antes de mostrar el formulario
  const ve = async (usuario) => (await pedir('GET', `/api/encuestas/${id}/comentarios`, { usuario })).json.data.falta_apodo;
  assert.deepEqual([await ve('sinapodo1'), await ve('ana'), await ve()], [true, false, false]);

  const publico = (await pedir('GET', `/api/encuestas/${id}/comentarios`)).json.data;
  assert.equal(publico.total, 2);
  assert.equal(publico.comentarios[0].autor, 'Apodo ana');
  assert.ok(!JSON.stringify(publico).includes('Persona ana'), 'el nombre de la cuenta no se publica');
  assert.ok(!JSON.stringify(publico).includes('example.com'), 'el correo no se publica');
});

test('apodo: validación, unicidad, cambio y lo publicado sin apodo', async () => {
  const definir = (usuario, apodo) => pedir('PUT', '/api/usuarios/apodo', { usuario, cuerpo: { apodo } });
  assert.equal((await definir(undefined, 'Nadie')).status, 401);
  for (const malo of ['', 'ab', 'x'.repeat(31), 'a@b.com', '123', '-ana', 'Modera dor', 'аdmin ruso', 5]) {
    assert.equal((await definir('nick1', malo)).json.error, 'INVALID_NICKNAME', String(malo));
  }
  assert.equal((await definir('nick1', '  Ñandú    Veloz ')).json.data.apodo, 'Ñandú Veloz');
  assert.equal((await definir('nick2', 'ñandu veloz')).json.error, 'NICKNAME_TAKEN');
  assert.equal((await pedir('GET', '/api/usuarios/perfil', { usuario: 'nick1' })).json.data.apodo, 'Ñandú Veloz');

  // Comentario anterior a los apodos: autor_nombre guarda el nombre real y no se muestra
  const id = (await pedir('POST', '/api/encuestas', {
    usuario: 'apododuenio', cuerpo: { titulo: 'Apodos', comentarios: 'publicos', opciones: [{ texto_opcion: 'Si' }, { texto_opcion: 'No' }] }
  })).json.data.id_encuesta;
  await db('comentario').insert({ id_encuesta: id, id_usuario: 'viejo', autor_nombre: 'Nombre Real', texto: 'Antiguo' });
  const autor = async () => (await pedir('GET', `/api/encuestas/${id}/comentarios`)).json.data.comentarios[0].autor;
  assert.equal(await autor(), 'Usuario sin apodo');
  assert.equal((await definir('viejo', 'El Viejo')).status, 200);
  assert.equal(await autor(), 'El Viejo');
  assert.equal((await definir('viejo', 'Otro Apodo')).status, 200);
  assert.equal(await autor(), 'Otro Apodo');
  assert.equal((await db('comentario').where({ id_encuesta: id }).first()).autor_nombre, 'Nombre Real');

  await db('sancion').insert({ id_usuario: 'viejo', motivo: 'spam' });
  assert.equal((await definir('viejo', 'Nuevo mas')).json.error, 'NICKNAME_SUSPENDED');
});

test('en modo "registrados" sin sesión no se entrega el texto', async () => {
  const id = await crear('registrados');
  await pedir('POST', `/api/encuestas/${id}/comentarios`, { usuario: 'ana', cuerpo: { texto: 'Reservado' } });
  const sinSesion = (await pedir('GET', `/api/encuestas/${id}/comentarios`)).json.data;
  assert.equal(sinSesion.requiere_ingreso, true);
  assert.ok(!JSON.stringify(sinSesion).includes('Reservado'));
  assert.equal((await pedir('GET', `/api/encuestas/${id}/comentarios`, { usuario: 'beto' })).json.data.comentarios[0].texto, 'Reservado');
  // Solo el creador configura
  const ruta = `/api/encuestas/${id}/comentarios/configuracion`;
  assert.equal((await pedir('PUT', ruta, { usuario: 'beto', cuerpo: { comentarios: 'publicos' } })).status, 404);
  assert.equal((await pedir('PUT', ruta, { usuario: 'duenio', cuerpo: { comentarios: 'publicos' } })).status, 200);
});

test('moderación: solo el admin designado por consola; ocultar, suspender y retirar', async () => {
  const id = await crear('publicos');
  const nuevo = (await pedir('POST', `/api/encuestas/${id}/comentarios`, { usuario: 'ana', cuerpo: { texto: 'Ofensivo' } })).json.data.id;
  assert.equal((await pedir('POST', `/api/encuestas/${id}/denuncias`, { cuerpo: { categoria: 'injurias', id_comentario: nuevo } })).status, 201);
  assert.equal((await pedir('GET', '/api/moderacion/denuncias', { usuario: 'mod' })).status, 403);
  admin('agregar', 'MOD@example.com');
  assert.match(admin('listar'), /mod@example\.com/);
  const lista = (await pedir('GET', '/api/moderacion/denuncias', { usuario: 'mod' })).json.data;
  assert.equal(lista.filas[0].comentario_texto, 'Ofensivo');

  const mod = (ruta, cuerpo) => pedir('PUT', `/api/moderacion/${ruta}`, { usuario: 'mod', cuerpo });
  assert.equal((await mod(`comentarios/${nuevo}`, { visible: false })).json.error, 'REASON_REQUIRED');
  assert.equal((await mod(`comentarios/${nuevo}`, { visible: false, motivo: 'Injurias' })).status, 200);
  assert.equal((await pedir('GET', `/api/encuestas/${id}/comentarios`)).json.data.total, 0);
  assert.equal((await pedir('GET', `/api/encuestas/${id}/comentarios`, { usuario: 'ana' })).json.data.comentarios[0].motivo, 'Injurias');
  await mod(`comentarios/${nuevo}/autor`, { suspendido: true, motivo: 'Reincidencia' });
  assert.equal((await pedir('POST', `/api/encuestas/${id}/comentarios`, { usuario: 'ana', cuerpo: { texto: 'x' } })).json.error, 'COMMENTS_SUSPENDED');

  assert.equal((await mod(`encuestas/${id}`, { retirada: true, motivo: 'Orden judicial' })).status, 200);
  assert.equal((await pedir('GET', `/api/encuestas/${id}`)).status, 410);
  assert.equal((await pedir('GET', `/api/encuestas/${id}/comentarios`)).status, 410);
  assert.equal((await pedir('DELETE', `/api/encuestas/${id}`, { usuario: 'duenio' })).status, 410);
  assert.ok(!(await pedir('GET', '/api/encuestas')).json.data.encuestas.some((e) => e.id_encuesta === id));
  assert.equal((await mod(`encuestas/${id}`, { retirada: false, motivo: 'Orden revocada' })).status, 200);
  assert.equal((await pedir('GET', `/api/encuestas/${id}`)).status, 200);
  admin('quitar', 'mod@example.com');
  assert.equal((await pedir('GET', '/api/moderacion/denuncias', { usuario: 'mod' })).status, 403);
});

test('el registro legal sobrevive al borrado, el voto guarda su IP fuera de él y detecta alteraciones', async () => {
  const id = await crear('publicos');
  await pedir('POST', `/api/encuestas/${id}/comentarios`, { usuario: 'ana2', cuerpo: { texto: 'Queda registrado', acepta_reglamento: '2026-12-28' } });
  const opcion = (await pedir('GET', `/api/encuestas/${id}`)).json.data.opciones[0].id_opcion;
  assert.equal((await pedir('POST', `/api/encuestas/${id}/votar`, { usuario: 'ana2', cuerpo: { id_opcion: opcion } })).status, 201);
  assert.ok((await db('voto_encuesta').where({ id_encuesta: id }).first()).ip, 'el voto guarda la IP');
  const mios = (await pedir('GET', '/api/usuarios/mis-votos', { usuario: 'ana2' })).json.data.votos;
  assert.ok(mios.length && !('ip' in mios[0]), 'la IP no sale por la API');
  assert.equal((await pedir('DELETE', `/api/encuestas/${id}`, { usuario: 'duenio' })).status, 200);

  const exportado = JSON.parse(admin('exportar', '--encuesta', String(id)));
  assert.deepEqual(exportado.filas.map((f) => f.evento), ['encuesta_creada', 'comentario_publicado', 'encuesta_eliminada']);
  const datos = JSON.parse(exportado.filas[1].datos);
  assert.equal(datos.email, 'ana2@example.com');
  assert.ok(datos.conexion.ip);
  assert.equal(exportado.integridad.ok, true);

  assert.match(admin('verificar'), /íntegro/);
  await db('registro_legal').where({ id: exportado.filas[1].id }).update({ datos: '{}' });
  assert.throws(() => admin('verificar'), /ALTERADO|Command failed/);
});

test('el autor borra su comentario; otra persona no puede', async () => {
  const id = (await pedir('POST', '/api/encuestas', {
    usuario: 'otro', cuerpo: { titulo: 'Para borrar', comentarios: 'publicos', opciones: [{ texto_opcion: 'Si' }, { texto_opcion: 'No' }] }
  })).json.data.id_encuesta;
  const nuevo = (await pedir('POST', `/api/encuestas/${id}/comentarios`, { usuario: 'dora', cuerpo: { texto: 'Me arrepiento', acepta_reglamento: '2026-12-28' } })).json.data.id;
  const ruta = `/api/encuestas/${id}/comentarios/${nuevo}`;
  assert.equal((await pedir('DELETE', ruta)).status, 401);
  assert.equal((await pedir('DELETE', ruta, { usuario: 'otro' })).status, 404);
  assert.equal((await pedir('DELETE', ruta, { usuario: 'dora' })).status, 200);
  for (const usuario of [undefined, 'dora', 'otro']) {
    assert.equal((await pedir('GET', `/api/encuestas/${id}/comentarios`, { usuario })).json.data.total, 0);
  }
});

// ---------- Respuestas ----------
const encuestaDe = async (usuario, comentarios = 'publicos') => (await pedir('POST', '/api/encuestas', {
  usuario, cuerpo: { titulo: 'Con hilos', comentarios, opciones: [{ texto_opcion: 'Si' }, { texto_opcion: 'No' }] }
})).json.data.id_encuesta;
const comentar = (id, usuario, texto, id_padre) => pedir('POST', `/api/encuestas/${id}/comentarios`,
  { usuario, cuerpo: { texto, id_padre, acepta_reglamento: '2026-12-28' } });
const ver = async (id, query = {}, usuario) => {
  const headers = usuario ? { Authorization: `Bearer ok:${usuario}` } : {};
  const r = await fetch(`${base}/api/encuestas/${id}/comentarios?${new URLSearchParams({ unique_id: 'u1', ...query })}`, { headers });
  return (await r.json()).data;
};
const textos = (data) => data.comentarios.map((c) => c.texto);
const serie = (prefijo, desde, hasta) => Array.from({ length: Math.abs(hasta - desde) + 1 },
  (_, i) => `${prefijo}${desde + (hasta >= desde ? i : -i)}`);

test('respuestas: raíz de 10 en 10 y respuestas de 5 en 5, con cursor', async () => {
  const id = await encuestaDe('hilos1');
  const raices = [];
  // Distintas cuentas: el límite de publicaciones es por cuenta y por hora
  for (let i = 1; i <= 23; i++) raices.push((await comentar(id, `eva${i % 3}`, `raiz${i}`)).json.data.id);
  for (let i = 1; i <= 12; i++) assert.equal((await comentar(id, 'fede', `resp${i}`, raices[0])).status, 201);

  const t1 = await ver(id);
  assert.deepEqual(textos(t1), serie('raiz', 23, 14));
  assert.equal(t1.hay_mas, true);
  assert.equal(t1.total, 35);
  // Uno nuevo en el medio no corre el cursor
  await comentar(id, 'eva0', 'raiz24');
  const t2 = await ver(id, { cursor: t1.comentarios.at(-1).id });
  assert.deepEqual(textos(t2), serie('raiz', 13, 4));
  const t3 = await ver(id, { cursor: t2.comentarios.at(-1).id });
  assert.deepEqual(textos(t3), serie('raiz', 3, 1));
  assert.equal(t3.hay_mas, false);
  assert.equal(t3.comentarios.at(-1).respuestas, 12);

  const r1 = await ver(id, { padre: raices[0] });
  assert.deepEqual(textos(r1), serie('resp', 1, 5));
  assert.equal(r1.comentarios[0].nivel, 2);
  const r2 = await ver(id, { padre: raices[0], cursor: r1.comentarios.at(-1).id });
  assert.deepEqual(textos(r2), serie('resp', 6, 10));
  assert.equal(r2.hay_mas, true);
  const r3 = await ver(id, { padre: raices[0], cursor: r2.comentarios.at(-1).id });
  assert.deepEqual(textos(r3), serie('resp', 11, 12));
  assert.equal(r3.hay_mas, false);
  assert.ok(!JSON.stringify(r1).includes('example.com'));
});

test('respuestas: tope de niveles, padre válido, registro y modo "registrados"', async () => {
  const id = await encuestaDe('hilos2', 'registrados');
  const otra = await encuestaDe('hilos2');
  process.env.COMENTARIOS_MAX_NIVELES = '3';
  try {
    const a = (await comentar(id, 'gabi', 'uno')).json.data.id;
    const b = (await comentar(id, 'gabi', 'dos', a)).json.data.id;
    const c = (await comentar(id, 'gabi', 'tres', b)).json.data;
    assert.equal(c.comentario.nivel, 3);
    assert.equal((await comentar(id, 'gabi', 'cuatro', c.id)).json.error, 'MAX_DEPTH');
    assert.equal((await comentar(otra, 'gabi', 'cruzado', a)).json.error, 'COMMENT_NOT_FOUND');
    assert.equal((await comentar(id, 'gabi', 'texto', String(a))).json.error, 'COMMENT_NOT_FOUND');
    assert.equal((await ver(id, {}, 'gabi')).max_niveles, 3);

    const sinSesion = await ver(id, { padre: a });
    assert.equal(sinSesion.requiere_ingreso, true);
    assert.deepEqual(sinSesion.comentarios, []);

    const fila = await db('registro_legal').where({ id_comentario: b, evento: 'comentario_publicado' }).first();
    assert.equal(JSON.parse(fila.datos).id_padre, a);
  } finally {
    delete process.env.COMENTARIOS_MAX_NIVELES;
  }
});

test('respuestas: lo eliminado u oculto deja marcador solo si tiene respuestas a la vista', async () => {
  const id = await encuestaDe('hilos3');
  const a = (await comentar(id, 'hugo', 'raiz secreta')).json.data.id;
  const b = (await comentar(id, 'ines', 'media secreta', a)).json.data.id;
  const c = (await comentar(id, 'juan', 'hoja', b)).json.data.id;
  const borrar = (cid, usuario) => pedir('DELETE', `/api/encuestas/${id}/comentarios/${cid}`, { usuario });
  assert.equal((await borrar(a, 'hugo')).status, 200);
  admin('agregar', 'mod@example.com');
  assert.equal((await pedir('PUT', `/api/moderacion/comentarios/${b}`, { usuario: 'mod', cuerpo: { visible: false, motivo: 'Agravio' } })).status, 200);
  admin('quitar', 'mod@example.com');

  // Ni autor ni texto en los marcadores, a cualquier profundidad
  const raiz = await ver(id);
  assert.deepEqual(raiz.comentarios, [{ id: a, id_padre: null, nivel: 1, respuestas: 1, marcador: true }]);
  assert.equal(raiz.total, 1);
  assert.deepEqual((await ver(id, { padre: a })).comentarios, [{ id: b, id_padre: a, nivel: 2, respuestas: 1, marcador: true }]);
  const propio = (await ver(id, { padre: a }, 'ines')).comentarios[0];
  assert.equal(propio.texto, 'media secreta');
  assert.equal(propio.motivo, 'Agravio');

  assert.equal((await comentar(id, 'juan', 'x', a)).json.error, 'COMMENT_UNAVAILABLE');
  assert.equal((await comentar(id, 'ines', 'x', b)).json.error, 'COMMENT_UNAVAILABLE');

  assert.equal((await borrar(c, 'juan')).status, 200);
  assert.deepEqual((await ver(id)).comentarios, []);
  // Su autora sigue viendo el oculto, y por eso el marcador de arriba
  assert.equal((await ver(id, {}, 'ines')).comentarios[0].marcador, true);
});

test('un voto por IP: solo sin cuenta, activo por defecto y desactivable', async () => {
  const opciones = [{ texto_opcion: 'Si' }, { texto_opcion: 'No' }];
  const sesion = async () => (await pedir('GET', '/api/anonimo/sesion')).json.data.token;
  const votar = async (id, opcion, { usuario, anon } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (usuario) headers.Authorization = `Bearer ok:${usuario}`;
    if (anon) headers['X-Anon-Token'] = anon;
    const r = await fetch(`${base}/api/encuestas/${id}/votar?unique_id=u1`, { method: 'POST', headers, body: JSON.stringify({ id_opcion: opcion }) });
    return { status: r.status, json: await r.json() };
  };
  const crearCon = async (cuerpo) => {
    const id = (await pedir('POST', '/api/encuestas', { usuario: 'ipduenio', cuerpo: { titulo: 'Voto por IP', opciones, ...cuerpo } })).json.data.id_encuesta;
    return [id, (await pedir('GET', `/api/encuestas/${id}`)).json.data.opciones[0].id_opcion];
  };
  const manana = new Date(Date.now() + 86400000).toISOString();

  const [anonima, op] = await crearCon({ modo: 'anonima', fecha_finalizacion: manana });
  assert.equal((await votar(anonima, op, { anon: await sesion() })).status, 201);
  const segundo = await sesion();
  assert.equal((await votar(anonima, op, { anon: segundo })).json.error, 'ALREADY_VOTED_IP');
  const ruta = `/api/encuestas/${anonima}/voto-por-ip`;
  assert.equal((await pedir('PUT', ruta, { usuario: 'v2', cuerpo: { activo: false } })).status, 404);
  assert.equal((await pedir('PUT', ruta, { usuario: 'ipduenio', cuerpo: { activo: false } })).status, 200);
  assert.equal((await votar(anonima, op, { anon: segundo })).status, 201);

  // Con cuenta de Google no hay límite por IP
  const [google, opG] = await crearCon({ modo: 'google' });
  assert.equal((await votar(google, opG, { usuario: 'v1' })).status, 201);
  assert.equal((await votar(google, opG, { usuario: 'v2' })).status, 201);
});

test('IPs bloqueadas: solo moderadores; frena publicar y votar, no leer ni denunciar', async () => {
  admin('agregar', 'jefa@example.com');
  const id = (await pedir('POST', '/api/encuestas', {
    usuario: 'otro', cuerpo: { titulo: 'Bloqueo', comentarios: 'publicos', opciones: [{ texto_opcion: 'Si' }, { texto_opcion: 'No' }] }
  })).json.data.id_encuesta;
  // El proxy local informa la IP real en X-Forwarded-For
  const desde = async (ip, metodo, ruta, usuario, cuerpo) => (await fetch(`${base}${ruta}?unique_id=u1`, {
    method: metodo, body: cuerpo && JSON.stringify(cuerpo),
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip, ...(usuario && { Authorization: `Bearer ok:${usuario}` }) }
  })).status;
  const comentario = { texto: 'Spam', acepta_reglamento: '2026-12-28' };
  // Estos pedidos van por fetch directo: el apodo se carga a mano
  await db('usuario').insert({ id_usuario: 'eva', apodo: 'Apodo eva' }).onConflict('id_usuario').merge(['apodo']);
  const bloqueo = { ip: '203.0.113.9', motivo: 'Spam' };
  assert.equal((await pedir('POST', '/api/moderacion/ips', { usuario: 'otro', cuerpo: bloqueo })).status, 403);
  assert.equal((await pedir('POST', '/api/moderacion/ips', { usuario: 'jefa', cuerpo: { ip: 'x', motivo: 'm' } })).status, 400);
  assert.equal((await pedir('POST', '/api/moderacion/ips', { usuario: 'jefa', cuerpo: bloqueo })).status, 201);
  assert.equal(await desde('203.0.113.9', 'POST', `/api/encuestas/${id}/comentarios`, 'eva', comentario), 403);
  assert.equal(await desde('203.0.113.9', 'POST', `/api/encuestas/${id}/votar`, 'eva', { id_opcion: 1 }), 403);
  assert.equal(await desde('203.0.113.9', 'GET', `/api/encuestas/${id}`), 200);
  assert.equal(await desde('203.0.113.9', 'POST', `/api/encuestas/${id}/denuncias`, null, { categoria: 'otro' }), 201);
  assert.equal(await desde('203.0.113.10', 'POST', `/api/encuestas/${id}/comentarios`, 'eva', comentario), 201);
  const fila = (await pedir('GET', '/api/moderacion/ips', { usuario: 'jefa' })).json.data.filas[0];
  assert.equal((await pedir('DELETE', `/api/moderacion/ips/${fila.id}`, { usuario: 'jefa', cuerpo: { motivo: 'Error' } })).status, 200);
  assert.equal(await desde('203.0.113.9', 'POST', `/api/encuestas/${id}/comentarios`, 'eva', comentario), 201);
});
