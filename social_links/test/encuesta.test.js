// Pruebas del enlace para compartir (escape de HTML). Sin dependencias nuevas ni base de datos:
// el servicio getEncuestaById se sustituye con mock.module (Node >= 22.3, flag experimental).
// Correr con: npm test
import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import vm from 'node:vm';
import express from 'express';

const MALO = '<script>alert(1)</script>"\'&';
let encuestaDevuelta = null;
let llamadas = [];
let escapeHtml, jsString, renderEncuestaHtml, router;
let server, base;

before(async () => {
  mock.module(new URL('../src/services/encuestaService.js', import.meta.url).href, {
    namedExports: {
      getEncuestaById: async (id) => { llamadas.push(id); return encuestaDevuelta; }
    }
  });
  ({ escapeHtml, jsString, renderEncuestaHtml, default: router } = await import('../src/routes/encuesta.js'));
  const app = express();
  app.use('/encuesta', router);
  server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((r) => server.close(r));
  mock.reset();
});

test('escapeHtml escapa los cinco caracteres y tolera null', () => {
  assert.equal(escapeHtml(`<>&"'`), '&lt;&gt;&amp;&quot;&#39;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(5), '5');
});

test('jsString no deja cerrar el script ni usa separadores de linea', () => {
  const s = jsString('</script><!--  &');
  assert.ok(!s.includes('<') && !s.includes('>') && !s.includes('&'));
  assert.ok(!s.includes(' ') && !s.includes(' '));
  assert.equal(JSON.parse(s), '</script><!--  &');
});

test('renderEncuestaHtml: titulo y descripcion maliciosos quedan como texto', () => {
  const html = renderEncuestaHtml({ titulo: MALO, descripcion: MALO }, 'https://x.test/e?a="b"', 'https://encuesta.top/#/encuestas/1');
  assert.ok(!html.includes('<script>alert(1)'), 'no debe haber un script inyectado');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;&quot;&#39;&amp;'));
  // el unico <script> es el de la redireccion
  assert.equal((html.match(/<script>/g) || []).length, 1);
  assert.ok(!html.includes('url=https://x.test/e?a="b"'));
});

test('ruta: encuesta con <script> se sirve escapada', async () => {
  encuestaDevuelta = { id_encuesta: 7, titulo: MALO, descripcion: MALO };
  const r = await fetch(`${base}/encuesta/7`);
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.ok(!html.includes('<script>alert(1)'));
  assert.ok(html.includes('<title>&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('ruta: id invalido responde 404 sin consultar', async () => {
  llamadas = [];
  for (const id of ['abc', '0', '01', '1%27%20OR%201=1', '1.5', '9999999999999999', '-1']) {
    const r = await fetch(`${base}/encuesta/${id}`);
    assert.equal(r.status, 404, id);
  }
  assert.deepEqual(llamadas, []);
});

test('ruta: encuesta inexistente responde 404', async () => {
  encuestaDevuelta = undefined;
  const r = await fetch(`${base}/encuesta/12345`);
  assert.equal(r.status, 404);
});

test('ruta: el script traslada el codigo del # a la redireccion', async () => {
  encuestaDevuelta = { id_encuesta: 7, titulo: 'T', descripcion: null };
  const html = await (await fetch(`${base}/encuesta/7`)).text();
  assert.ok(html.includes('og:description" content="Votá'));
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const destino = (hash) => {
    let url;
    vm.runInNewContext(script, { window: { location: { hash, replace: (u) => { url = u; } } } });
    return url;
  };
  const codigo = 'a'.repeat(32);
  assert.ok(destino(`#invitacion=${codigo}`).endsWith(`/#/encuestas/7?invitacion=${codigo}`));
  for (const hash of ['', '#invitacion="><x']) assert.ok(destino(hash).endsWith('/#/encuestas/7'));
});

test('og:image usa la portada y, sin ella o con un valor raro, el icono', () => {
  const portada = 'ab'.repeat(16);
  const con = renderEncuestaHtml({ titulo: 'T', portada }, 'u', 'r');
  assert.ok(con.includes(`og:image" content="https://api.encuesta.top/api/portadas/${portada}-og.jpg"`));
  assert.ok(con.includes('twitter:card" content="summary_large_image"'));
  for (const valor of [null, '"><script>']) {
    const sin = renderEncuestaHtml({ titulo: 'T', portada: valor }, 'u', 'r');
    assert.ok(sin.includes('og:image" content="https://encuesta.top/icon-encuesta.png"'));
  }
});
