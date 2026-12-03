'use strict';
// Unitarias de src/auth/anonimo.js. No necesitan base de datos ni .env.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { definirEntorno, bloquearDotenv } = require('./helpers/entorno');

bloquearDotenv();
definirEntorno();
const anon = require('../src/auth/anonimo');

const firmarCon = (secreto, id) => crypto.createHmac('sha256', secreto).update(id).digest('hex');

test('generarToken produce id.firma verificable', () => {
  const t = anon.generarToken();
  assert.match(t, /^[0-9a-f]{64}\.[0-9a-f]{64}$/);
  const v = anon.verificarToken(t);
  assert.ok(v);
  assert.equal(v.token, t);
  assert.equal(v.id, t.split('.')[0]);
});

test('dos tokens generados son distintos', () => {
  assert.notEqual(anon.generarToken(), anon.generarToken());
});

test('token alterado (id o firma) se rechaza', () => {
  const t = anon.generarToken();
  const [id, firma] = t.split('.');
  const flip = (s) => (s[0] === 'a' ? 'b' : 'a') + s.slice(1);
  assert.equal(anon.verificarToken(`${flip(id)}.${firma}`), null);
  assert.equal(anon.verificarToken(`${id}.${flip(firma)}`), null);
});

test('token firmado con otra clave se rechaza', () => {
  const id = crypto.randomBytes(32).toString('hex');
  const ajeno = `${id}.${firmarCon('otra-clave-distinta-0123456789abcdef0123', id)}`;
  assert.equal(anon.verificarToken(ajeno), null);
  const propio = `${id}.${firmarCon(process.env.ANON_SECRET, id)}`;
  assert.ok(anon.verificarToken(propio));
});

test('entradas basura nunca lanzan y devuelven null', () => {
  const t = anon.generarToken();
  const basura = [undefined, null, 5, {}, [], '', 'x', 'a.b', t + '.', '.' + t, t.toUpperCase(),
    t.replace('.', ':'), ' ' + t, t + ' ', ['a', 'b'], 'g'.repeat(64) + '.' + 'g'.repeat(64)];
  for (const b of basura) assert.equal(anon.verificarToken(b), null, String(b));
});

test('idUsuarioAnonimo: prefijo anon_ + sha256 del id, estable y sin filtrar el token', () => {
  const t = anon.generarToken();
  const { id } = anon.verificarToken(t);
  const u = anon.idUsuarioAnonimo(id);
  assert.equal(u, 'anon_' + crypto.createHash('sha256').update(id).digest('hex'));
  assert.equal(u, anon.idUsuarioAnonimo(id));
  assert.ok(!u.includes(id));
  assert.ok(u.length <= 255);
});

test('sin ANON_SECRET (o corto) no se firma ni valida', () => {
  const guardado = process.env.ANON_SECRET;
  try {
    for (const malo of [undefined, '', 'corto']) {
      if (malo === undefined) delete process.env.ANON_SECRET; else process.env.ANON_SECRET = malo;
      assert.throws(() => anon.validarConfiguracion(), /ANON_SECRET/);
      assert.throws(() => anon.generarToken(), /ANON_SECRET/);
    }
  } finally {
    process.env.ANON_SECRET = guardado;
  }
  assert.doesNotThrow(() => anon.validarConfiguracion());
});

test('anonHabilitado solo con true o 1', () => {
  const guardado = process.env.ANON_ENABLED;
  try {
    const casos = { true: true, TRUE: true, 1: true, ' true ': true, false: false, '': false, 0: false, si: false };
    for (const [v, esperado] of Object.entries(casos)) {
      process.env.ANON_ENABLED = v;
      assert.equal(anon.anonHabilitado(), esperado, JSON.stringify(v));
    }
    delete process.env.ANON_ENABLED;
    assert.equal(anon.anonHabilitado(), false);
  } finally {
    process.env.ANON_ENABLED = guardado;
  }
});

function pedido({ cookie, header } = {}) {
  return { cookies: cookie ? { [anon.COOKIE_NAME]: cookie } : {}, headers: header ? { 'x-anon-token': header } : {} };
}

test('cargarAnon deja cookie y cabecera validadas por separado', () => {
  const a = anon.generarToken();
  const b = anon.generarToken();
  const req = pedido({ cookie: a, header: b });
  anon.cargarAnon(req, {}, () => {});
  assert.equal(req.anon.cookie.token, a);
  assert.equal(req.anon.header.token, b);
  assert.equal(anon.idsAnonimos(req).length, 2);
  assert.equal(anon.identidadEscritura(req).token, a, 'escribe con la cookie');

  const solo = pedido({ header: b });
  anon.cargarAnon(solo, {}, () => {});
  assert.equal(solo.anon.cookie, null);
  assert.equal(anon.identidadEscritura(solo).token, b);

  const mala = pedido({ cookie: 'x', header: 'y' });
  anon.cargarAnon(mala, {}, () => {});
  assert.deepEqual(mala.anon, { cookie: null, header: null });
  assert.deepEqual(anon.idsAnonimos(mala), []);
});

test('idsAnonimos no repite cuando cookie y cabecera son la misma identidad', () => {
  const a = anon.generarToken();
  const req = pedido({ cookie: a, header: a });
  anon.cargarAnon(req, {}, () => {});
  assert.equal(anon.idsAnonimos(req).length, 1);
});

test('exigirAnon: sin cabecera valida responde 403 ANON_REQUIRED (la cookie sola no alcanza)', () => {
  const a = anon.generarToken();
  const req = pedido({ cookie: a });
  anon.cargarAnon(req, {}, () => {});
  let status, cuerpo;
  const res = { status(s) { status = s; return this; }, json(b) { cuerpo = b; return this; }, cookie() {} };
  assert.equal(anon.exigirAnon(req, res), false);
  assert.equal(status, 403);
  assert.equal(cuerpo.error, 'ANON_REQUIRED');
});

test('exigirAnon con cabecera sin cookie recrea la cookie HttpOnly/Lax de un anio', () => {
  const a = anon.generarToken();
  const req = pedido({ header: a });
  anon.cargarAnon(req, {}, () => {});
  let args;
  const res = { cookie(...x) { args = x; } };
  assert.equal(anon.exigirAnon(req, res), true);
  assert.equal(args[0], 'encuestas_top_anon');
  assert.equal(args[1], a);
  assert.equal(args[2].httpOnly, true);
  assert.equal(args[2].sameSite, 'lax');
  assert.equal(args[2].maxAge, 365 * 24 * 3600 * 1000);
});
