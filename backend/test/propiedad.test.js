'use strict';
// Unitarias de src/auth/propiedad.js (quién es dueño y quién puede escribir). Sin base ni .env.
const test = require('node:test');
const assert = require('node:assert/strict');
const { definirEntorno, bloquearDotenv } = require('./helpers/entorno');

bloquearDotenv();
definirEntorno();
const anon = require('../src/auth/anonimo');
const { esIdAnonimo, esDuenio, autorizarEscritura } = require('../src/auth/propiedad');

function req({ cookie, header, user, authFallo } = {}) {
  const r = {
    cookies: cookie ? { [anon.COOKIE_NAME]: cookie } : {},
    headers: header ? { 'x-anon-token': header } : {},
    user, authFallo
  };
  anon.cargarAnon(r, {}, () => {});
  return r;
}
function res() {
  const r = { cookies: [], status(s) { r.s = s; return r; }, json(b) { r.b = b; return r; }, cookie(...a) { r.cookies.push(a); } };
  return r;
}
const dueno = (t) => anon.idUsuarioAnonimo(anon.verificarToken(t).id);

test('esIdAnonimo distingue por prefijo y tolera no-strings', () => {
  assert.equal(esIdAnonimo('anon_abc'), true);
  assert.equal(esIdAnonimo('12345'), false);
  assert.equal(esIdAnonimo(undefined), false);
  assert.equal(esIdAnonimo(null), false);
  assert.equal(esIdAnonimo(7), false);
});

test('esDuenio con cuenta: mismo id (numero o texto) si, otro no, sin sesion no', () => {
  assert.equal(esDuenio(req({ user: { id: 'g1' } }), 'g1'), true);
  assert.equal(esDuenio(req({ user: { id: 12 } }), '12'), true);
  assert.equal(esDuenio(req({ user: { id: 'g2' } }), 'g1'), false);
  assert.equal(esDuenio(req(), 'g1'), false);
});

test('esDuenio anonimo: cookie o cabecera con el id dueño; otro token no', () => {
  const a = anon.generarToken();
  const b = anon.generarToken();
  const d = dueno(a);
  assert.equal(esDuenio(req({ header: a }), d), true);
  assert.equal(esDuenio(req({ cookie: a }), d), true);
  assert.equal(esDuenio(req({ cookie: b, header: a }), d), true, 'cualquiera de las dos');
  assert.equal(esDuenio(req({ header: b }), d), false);
  assert.equal(esDuenio(req(), d), false);
});

test('una cuenta con sesion no es dueña de una encuesta anonima', () => {
  const a = anon.generarToken();
  assert.equal(esDuenio(req({ user: { id: dueno(a) } }), dueno(a)), false);
});

test('autorizarEscritura anonima: sin cabecera 403 ANON_REQUIRED (cookie sola no alcanza)', () => {
  const a = anon.generarToken();
  const r = res();
  assert.equal(autorizarEscritura(req({ cookie: a }), r, { id_usuario: dueno(a) }, 'x'), false);
  assert.equal(r.s, 403);
  assert.equal(r.b.error, 'ANON_REQUIRED');
});

test('autorizarEscritura anonima: ajeno 404 POLL_NOT_FOUND_OR_UNAUTHORIZED, dueño true', () => {
  const a = anon.generarToken();
  const b = anon.generarToken();
  const r = res();
  assert.equal(autorizarEscritura(req({ header: b }), r, { id_usuario: dueno(a) }, 'no'), false);
  assert.equal(r.s, 404);
  assert.equal(r.b.error, 'POLL_NOT_FOUND_OR_UNAUTHORIZED');
  const ok = res();
  assert.equal(autorizarEscritura(req({ header: a }), ok, { id_usuario: dueno(a) }, 'no'), true);
  assert.equal(ok.s, undefined);
});

test('autorizarEscritura con cuenta: sin sesion 401, otra cuenta 404, la misma true', () => {
  const sin = res();
  assert.equal(autorizarEscritura(req(), sin, { id_usuario: 'g1' }, 'no'), false);
  assert.equal(sin.s, 401);
  const otra = res();
  assert.equal(autorizarEscritura(req({ user: { id: 'g2' } }), otra, { id_usuario: 'g1' }, 'no'), false);
  assert.equal(otra.s, 404);
  const ok = res();
  assert.equal(autorizarEscritura(req({ user: { id: 'g1' } }), ok, { id_usuario: 'g1' }, 'no'), true);
});

test('autorizarEscritura con cuenta: el fallo de sesion diferido se devuelve tal cual', () => {
  const r = res();
  const authFallo = { status: 401, body: { success: false, message: 'Sesión expirada' } };
  assert.equal(autorizarEscritura(req({ authFallo }), r, { id_usuario: 'g1' }, 'no'), false);
  assert.equal(r.s, 401);
  assert.equal(r.b.message, 'Sesión expirada');
});
