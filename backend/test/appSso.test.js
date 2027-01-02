'use strict';
// Sesiones de otras apps del SSO: se rechazan en todos los middlewares. Sin base de datos.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const path = require('path');
const E = require('./helpers/entorno');

E.bloquearDotenv();

test('solo se aceptan sesiones de las apps configuradas', async (t) => {
  const falso = E.crearSsoFalso();
  const url = await falso.iniciar();
  E.definirEntorno({ URL_AUTH_SERVICE: url, DB_HOST: '127.0.0.1', DB_NAME: 'x_test', DB_USER: 'x', DB_PASSWORD: '' });

  // `usuario` en memoria: registra qué filas se habrían creado
  const creados = [];
  const rutaUsuario = path.join(E.SRC, 'models', 'Usuario.js');
  require.cache[rutaUsuario] = {
    id: rutaUsuario, filename: rutaUsuario, loaded: true, children: [], paths: [],
    exports: { obtenerPorId: async () => null, crear: async (u) => { creados.push(u.id_usuario); } }
  };
  const express = require(path.join(E.RAIZ, 'node_modules', 'express'));
  const auth = require('../src/auth/sso');
  const db = require('../src/database/connection');

  const app = express();
  const nombres = ['authSesion', 'authSesionOpcional', 'authSesionDiferida', 'authVerificar', 'authVerificarOpcional'];
  for (const n of nombres) {
    app.get(`/${n}`, auth[n], (req, res) => res.json({ user: req.user ? req.user.id : null, fallo: req.authFallo || null }));
  }
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const avisos = [];
  const original = { warn: console.warn, error: console.error, log: console.log };
  console.warn = (m) => avisos.push(String(m));
  console.error = console.log = () => {};
  t.after(async () => {
    Object.assign(console, original);
    server.close();
    await db.destroy();
    await falso.cerrar();
  });

  const pedir = async (nombre, id) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/${nombre}?unique_id=u1`,
      { headers: { Authorization: `Bearer ok:${id}` } });
    return { status: r.status, json: await r.json() };
  };

  await t.test('app propia: pasa en todos', async () => {
    for (const n of nombres) {
      const r = await pedir(n, 'ana');
      assert.equal(r.status, 200, n);
      assert.equal(r.json.user, 'ana', n);
    }
  });

  await t.test('otra app o sin app_id: 401 o anónimo, sin crear usuario ni bloquear la IP', async () => {
    creados.length = 0;
    // Se repite (verify y luego caché/extend) por encima del tope de 3 fallos del limitador
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      for (const id of ['ajeno1', 'sinapp1', 'sinnombre_ajeno']) {
        const rechazado = id !== 'sinnombre_ajeno'; // {id} con app propia: se acepta
        for (const n of ['authSesion', 'authVerificar']) {
          const r = await pedir(n, id);
          assert.equal(r.status, rechazado ? 401 : 200, `${n} ${id}`);
          if (rechazado) {
            assert.equal(r.json.require_reauth, true);
            assert.equal(r.json.error, 'SSO_APP_NOT_ALLOWED');
          }
        }
        for (const n of ['authSesionOpcional', 'authVerificarOpcional', 'authSesionDiferida']) {
          const r = await pedir(n, id);
          assert.equal(r.status, 200, `${n} ${id}`);
          assert.equal(r.json.user, rechazado ? null : id, `${n} ${id}`);
          if (rechazado && n === 'authSesionDiferida') {
            assert.equal(r.json.fallo.status, 401);
            assert.equal(r.json.fallo.body.require_reauth, true);
          }
        }
      }
    }
    assert.ok(creados.every((id) => id === 'sinnombre_ajeno'), creados.join());
    assert.equal((await pedir('authSesion', 'ana')).status, 200);
  });

  await t.test('camino extend (token que verify rechaza) también filtra', async () => {
    assert.equal((await pedir('authVerificar', 'caducado_ajeno')).status, 401);
    assert.equal((await pedir('authVerificar', 'caducado_beto')).json.user, 'caducado_beto');
  });

  await t.test('lista con varios valores y espacios', async () => {
    process.env.SSO_APP_IDS = ' app_pruebas , otra_app ,';
    assert.equal((await pedir('authVerificar', 'ajeno2')).status, 200);
    assert.equal((await pedir('authVerificar', 'sinapp2')).status, 401);
  });

  await t.test('sin SSO_APP_IDS no se filtra y se avisa', async () => {
    for (const valor of ['', ' , ']) {
      process.env.SSO_APP_IDS = valor;
      avisos.length = 0;
      auth.avisarConfiguracionSso();
      assert.match(avisos[0], /SSO_APP_IDS/);
      assert.equal((await pedir('authVerificar', 'ajeno3')).status, 200);
      assert.equal((await pedir('authVerificar', 'sinapp3')).status, 200);
    }
  });
});
