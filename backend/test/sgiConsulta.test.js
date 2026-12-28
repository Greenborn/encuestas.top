'use strict';
// Aviso al SGI de consultas del detalle. Sin base de datos: se intercepta fetch, nunca sale nada a la red.
const test = require('node:test');
const assert = require('node:assert/strict');
const { definirEntorno, bloquearDotenv } = require('./helpers/entorno');

bloquearDotenv();
definirEntorno();
const eventosSgi = require('../src/utils/eventosSgi');

// Captura los envíos al SGI en lugar de hacer peticiones reales
function capturarEnvios(t) {
  const original = globalThis.fetch;
  const envios = [];
  const previos = { url: process.env.SGI_EVENTOS_URL, key: process.env.SGI_EVENTOS_API_KEY };
  process.env.SGI_EVENTOS_URL = 'http://127.0.0.1:9/sgi-falso';
  process.env.SGI_EVENTOS_API_KEY = 'clave-falsa';
  globalThis.fetch = async (url, opciones) => {
    envios.push({ url, cuerpo: JSON.parse(opciones.body) });
    return { ok: true, status: 201 };
  };
  t.after(() => {
    globalThis.fetch = original;
    process.env.SGI_EVENTOS_URL = previos.url ?? '';
    process.env.SGI_EVENTOS_API_KEY = previos.key ?? '';
  });
  return envios;
}

test('consulta de encuesta pública: evento con título', async (t) => {
  const envios = capturarEnvios(t);
  await eventosSgi.consultaRegistrada({ id_encuesta: 7, titulo: 'Pública', modo: 'google', privada: 0 });
  assert.equal(envios.length, 1);
  assert.equal(envios[0].cuerpo.tipo, 'encuesta_consultada');
  assert.equal(envios[0].cuerpo.datos.id_encuesta, 7);
  assert.equal(envios[0].cuerpo.datos.titulo, 'Pública');
  assert.equal(envios[0].cuerpo.datos.privada, false);
  assert.match(envios[0].cuerpo.mensaje, /#7: Pública/);
});

test('consulta de encuesta privada: sin título en el evento ni en el mensaje', async (t) => {
  const envios = capturarEnvios(t);
  await eventosSgi.consultaRegistrada({ id_encuesta: 8, titulo: 'Secreta', modo: 'invitacion', privada: 1 });
  assert.equal(envios.length, 1);
  const { mensaje, datos } = envios[0].cuerpo;
  assert.equal(datos.privada, true);
  assert.equal(datos.titulo, undefined);
  assert.ok(!JSON.stringify(envios[0].cuerpo).includes('Secreta'));
  assert.match(mensaje, /#8 \(privada\)/);
});

test('sin SGI_EVENTOS_URL/API_KEY no se envía nada', async (t) => {
  const envios = capturarEnvios(t);
  process.env.SGI_EVENTOS_URL = '';
  await eventosSgi.consultaRegistrada({ id_encuesta: 9, titulo: 'X', modo: 'anonima', privada: 0 });
  assert.equal(envios.length, 0);
});

test('dedupe: una vez por visitante, encuesta y ventana', async (t) => {
  const envios = capturarEnvios(t);
  let ahora = 1000000;
  t.mock.method(Date, 'now', () => ahora);
  const encuesta = { id_encuesta: 20, titulo: 'D', modo: 'anonima', privada: 0 };
  const ana = { ip: '10.0.0.1' };
  await eventosSgi.consultaRegistrada(encuesta, ana);
  await eventosSgi.consultaRegistrada(encuesta, ana);
  assert.equal(envios.length, 1);
  await eventosSgi.consultaRegistrada(encuesta, { ip: '10.0.0.2' });
  await eventosSgi.consultaRegistrada({ ...encuesta, id_encuesta: 21 }, ana);
  assert.equal(envios.length, 3);
  await eventosSgi.votoRegistrado(encuesta);
  await eventosSgi.votoRegistrado(encuesta);
  assert.equal(envios.length, 5); // cada voto avisa
  ahora += 15 * 60000 - 1;
  await eventosSgi.consultaRegistrada(encuesta, ana);
  assert.equal(envios.length, 5);
  ahora += 1;
  await eventosSgi.consultaRegistrada(encuesta, ana);
  assert.equal(envios.length, 6);
});

test('dedupe de inicio de sesión por usuario', async (t) => {
  const envios = capturarEnvios(t);
  await eventosSgi.inicioSesion({ user: { id: 'u1' }, ip: '10.0.0.3' });
  await eventosSgi.inicioSesion({ user: { id: 'u1' }, ip: '10.0.0.4' });
  await eventosSgi.inicioSesion({ user: { id: 'u2' }, ip: '10.0.0.3' });
  assert.equal(envios.length, 2);
});

test('comentario nuevo: avisa con el texto y la IP, sin nombre ni correo', async (t) => {
  const envios = capturarEnvios(t);
  await eventosSgi.comentarioPublicado({ id_encuesta: 7, id_comentario: 3, id_padre: null, texto: 'Hola', privada: 0, ip: '203.0.113.5' });
  await eventosSgi.comentarioPublicado({ id_encuesta: 7, id_comentario: 4, id_padre: 3, texto: 'Chau', privada: 1 });
  assert.equal(envios.length, 2);
  assert.equal(envios[0].cuerpo.tipo, 'comentario_publicado');
  assert.deepEqual(envios[0].cuerpo.datos, { id_encuesta: 7, id_comentario: 3, id_padre: null, texto: 'Hola', privada: false, ip: '203.0.113.5' });
  assert.match(envios[0].cuerpo.mensaje, /^Nuevo comentario en la encuesta #7: Hola/);
  assert.match(envios[1].cuerpo.mensaje, /^Nueva respuesta en la encuesta #7 \(privada\): Chau/);
});
