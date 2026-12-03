'use strict';
// Matriz de permisos: sobre cada ruta de escritura, quién no es dueño no cambia nada.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const path = require('path');
const E = require('./helpers/entorno');

const conf = E.configDbDePrueba();
if (!conf.ok) {
  test('autorización omitida: sin TEST_DB_*', { skip: conf.motivo }, () => {});
  return;
}
E.exigirBaseSegura(conf.cfg);

test('autorización de escrituras', async (t) => {
  const sso = E.crearSsoFalso();
  const url = await sso.iniciar();
  const { app, db } = E.cargarApp({
    DB_HOST: conf.cfg.host, DB_PORT: String(conf.cfg.port), DB_USER: conf.cfg.user,
    DB_PASSWORD: conf.cfg.password, DB_NAME: conf.cfg.database, URL_AUTH_SERVICE: url, SSO_SERVICE_URL: url
  });
  await db.migrate.latest({ directory: path.join(E.SRC, 'database', 'migrations') });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const log = console.log; console.log = () => {};
  t.after(async () => { console.log = log; server.close(); await db.destroy(); await sso.cerrar(); });

  const pedir = async (metodo, ruta, quien = {}, cuerpo) => {
    const r = await fetch(`${base}${ruta}?unique_id=u1`, {
      method: metodo, headers: { 'Content-Type': 'application/json', ...quien }, body: cuerpo && JSON.stringify(cuerpo)
    });
    return { status: r.status, json: await r.json() };
  };
  const cuenta = (id) => ({ Authorization: `Bearer ok:${id}` });
  const anonimo = async () => ({ 'X-Anon-Token': (await pedir('GET', '/anonimo/sesion')).json.data.token });
  const crear = async (quien, modo) => {
    const r = await pedir('POST', '/encuestas', quien, {
      titulo: 'Permisos', modo, cantidad_invitaciones: 2,
      fecha_finalizacion: new Date(Date.now() + 5 * 86400000).toISOString(),
      opciones: [{ texto_opcion: 'A' }, { texto_opcion: 'B' }, { texto_opcion: 'C' }]
    });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return r.json.data;
  };
  const foto = async (id) => JSON.stringify([
    await db('encuesta').select('titulo', 'id_usuario', 'modo').where({ id_encuesta: id }),
    await db('opcion_encuesta').where({ id_encuesta: id }).orderBy('id_opcion')
  ]);
  const escrituras = (e) => {
    const raiz = `/encuestas/${e.id_encuesta}`;
    const op = `${raiz}/opciones/${e.opciones[0].id_opcion}`;
    return [
      ['POST', `${raiz}/opciones`, { texto_opcion: 'X' }],
      ['PUT', op, { texto_opcion: 'X' }],
      ['DELETE', op],
      ['DELETE', raiz]
    ];
  };

  const ana = cuenta('ana');
  const navegadorDuenio = await anonimo();
  const otroNavegador = await anonimo();
  const casos = [
    { nombre: 'google', duenio: ana, modo: 'google' },
    { nombre: 'anónima de cuenta', duenio: ana, modo: 'anonima' },
    { nombre: 'invitación de cuenta', duenio: ana, modo: 'invitacion' },
    { nombre: 'anónima sin cuenta', duenio: navegadorDuenio, modo: 'anonima' },
    { nombre: 'invitación sin cuenta', duenio: navegadorDuenio, modo: 'invitacion' }
  ];

  for (const caso of casos) {
    await t.test(caso.nombre, async () => {
      const e = await crear(caso.duenio, caso.modo);
      const cookie = { Cookie: `encuestas_top_anon=${navegadorDuenio['X-Anon-Token']}` };
      const ajenos = [{}, cuenta('beto'), otroNavegador, cookie, { ...cuenta('beto'), ...otroNavegador },
        caso.duenio === ana ? navegadorDuenio : ana];
      const antes = await foto(e.id_encuesta);
      const rutas = escrituras(e);
      if (caso.modo === 'invitacion') rutas.push(['GET', `/encuestas/${e.id_encuesta}/invitaciones`]);
      for (const quien of ajenos) {
        for (const [metodo, ruta, cuerpo] of rutas) {
          const r = await pedir(metodo, ruta, quien, cuerpo);
          assert.ok([400, 401, 403, 404].includes(r.status), `${metodo} ${ruta} ${JSON.stringify(quien)} -> ${r.status}`);
        }
      }
      assert.equal(await foto(e.id_encuesta), antes);
      // el dueño sí puede, en orden: agregar, editar, borrar opción, borrar encuesta
      for (const [metodo, ruta, cuerpo] of escrituras(e)) {
        const r = await pedir(metodo, ruta, caso.duenio, cuerpo);
        assert.ok(r.status === 200 || r.status === 201, `dueño ${metodo} ${ruta} -> ${r.status} ${JSON.stringify(r.json)}`);
      }
    });
  }

  await t.test('no se toca una opción de otra encuesta usando la propia', async () => {
    const mia = await crear(cuenta('beto'), 'google');
    const ajena = await crear(ana, 'google');
    const antes = await foto(ajena.id_encuesta);
    const ruta = `/encuestas/${mia.id_encuesta}/opciones/${ajena.opciones[0].id_opcion}`;
    assert.equal((await pedir('PUT', ruta, cuenta('beto'), { texto_opcion: 'X' })).status, 404);
    assert.equal((await pedir('DELETE', ruta, cuenta('beto'))).status, 404);
    assert.equal(await foto(ajena.id_encuesta), antes);
  });

  await t.test('ids y tipos inválidos se rechazan sin error 500', async () => {
    const e = await crear(ana, 'google');
    const raiz = `/encuestas/${e.id_encuesta}`;
    const op = `${raiz}/opciones/${e.opciones[0].id_opcion}`;
    const antes = await foto(e.id_encuesta);
    assert.equal((await pedir('DELETE', `${raiz}abc`, ana)).status, 404);
    assert.equal((await pedir('PUT', `${op}abc`, ana, { texto_opcion: 'X' })).status, 404);
    for (const cuerpo of [{ texto_opcion: ['X'] }, { texto_opcion: { a: 1 } }, { color: ['#000000'] }]) {
      assert.equal((await pedir('PUT', op, ana, cuerpo)).status, 400, JSON.stringify(cuerpo));
    }
    assert.equal((await pedir('POST', `${raiz}/votar`, ana, { id_opcion: [e.opciones[0].id_opcion] })).status, 400);
    // campos que no se pueden editar se ignoran
    await pedir('PUT', op, ana, { id_encuesta: 999999, id_usuario: 'beto', modo: 'anonima' });
    assert.equal(await foto(e.id_encuesta), antes);
  });
  // Va al final: los fallos activan el limitador de intentos del paquete SSO
  await t.test('token inválido o cuenta con id reservado no escriben', async () => {
    const e = await crear(ana, 'google');
    const antes = await foto(e.id_encuesta);
    for (const quien of [{ Authorization: 'Bearer falso' }, cuenta('anon_x')]) {
      const r = await pedir('DELETE', `/encuestas/${e.id_encuesta}`, quien);
      assert.equal(r.status, 401, JSON.stringify(r.json));
    }
    assert.equal(await foto(e.id_encuesta), antes);
  });
});
