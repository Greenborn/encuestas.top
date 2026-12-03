'use strict';
// Unitarias de la clave por IP de los limitadores. Sin base de datos ni .env.
const test = require('node:test');
const assert = require('node:assert/strict');
const { definirEntorno, bloquearDotenv } = require('./helpers/entorno');

bloquearDotenv();
definirEntorno();
const { claveIp } = require('../src/middleware/anonLimiters');

test('IPv4 queda igual', () => {
  assert.equal(claveIp('1.2.3.4'), '1.2.3.4');
});

test('IPv4 mapeada a IPv6 (notacion punteada y hexadecimal) equivale a la IPv4', () => {
  assert.equal(claveIp('::ffff:1.2.3.4'), '1.2.3.4');
  assert.equal(claveIp('::ffff:102:304'), '1.2.3.4');
  assert.equal(claveIp('0:0:0:0:0:ffff:102:304'), '1.2.3.4');
  assert.equal(claveIp('::FFFF:1.2.3.4'), '1.2.3.4');
});

test('IPv6 se agrupa por /64: cambiar los 64 bits finales no da cupo nuevo', () => {
  const a = claveIp('2001:db8:1:2::1');
  const b = claveIp('2001:db8:1:2:aaaa:bbbb:cccc:dddd');
  assert.equal(a, b);
  assert.match(a, /^v6\/64:/);
});

test('IPv6 de redes distintas (/64 distinto) tienen claves distintas', () => {
  assert.notEqual(claveIp('2001:db8:1:2::1'), claveIp('2001:db8:1:3::1'));
});

test('zona de scope se ignora', () => {
  assert.equal(claveIp('fe80::1%eth0'), claveIp('fe80::2'));
});

test('entradas invalidas dan "desconocida" sin lanzar', () => {
  for (const x of [undefined, null, '', 5, {}, 'no-es-ip', '1.2.3', '1.2.3.4.5', '::g', ':::', '1:2:3:4:5:6:7:8:9']) {
    assert.equal(claveIp(x), 'desconocida', String(x));
  }
});

test('el ultimo octeto o bits de interfaz no cambian la clave v6 pero si el prefijo IPv4 distinto', () => {
  assert.notEqual(claveIp('1.2.3.4'), claveIp('1.2.3.5'));
});
