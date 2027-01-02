const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const express = require('express');
const { crearSsoClient, recordarIp } = require('../src/auth/ssoClienteIp');

test('el SSO recibe la IP de cada usuario, también con pedidos simultáneos', async (t) => {
  const sso = http.createServer((req, res) => res.end(req.headers['x-client-ip'] || ''));
  await new Promise((r) => sso.listen(0, '127.0.0.1', r));
  const cliente = crearSsoClient({ ssoBaseUrl: `http://127.0.0.1:${sso.address().port}` });
  const app = express();
  app.set('trust proxy', 'loopback');
  app.use(express.json(), recordarIp);
  app.post('/', async (req, res) => res.send((await cliente.verifyToken('t', 'u')).data));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => { sso.close(); server.close(); });

  const ver = async (ip) => (await fetch(`http://127.0.0.1:${server.address().port}/`, {
    method: 'POST', headers: { 'x-forwarded-for': ip, 'content-type': 'application/json' }, body: '{}'
  })).text();
  const ips = ['198.51.100.1', '198.51.100.2'];
  assert.deepEqual(await Promise.all(ips.map(ver)), ips);
});
