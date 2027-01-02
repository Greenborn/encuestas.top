'use strict';
// Subidas parciales: no se publican y se borran si quedan abandonadas. No necesita base de datos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { cargarApp } = require('./helpers/entorno');

// os.tmpdir() lee TMPDIR en cada llamada: todo queda en una carpeta temporal propia
const base = require('node:fs').mkdtempSync(path.join(os.tmpdir(), 'subidas-'));
process.env.TMPDIR = base;
test.after(() => fs.rm(base, { recursive: true, force: true }));

const HEX = 'a'.repeat(32);
const existe = (ruta) => fs.access(ruta).then(() => true, () => false);
const envejecer = (ruta, ms) => fs.utimes(ruta, new Date(Date.now() - ms), new Date(Date.now() - ms));
async function crear(ruta) {
  await fs.mkdir(path.dirname(ruta), { recursive: true });
  await fs.writeFile(ruta, 'contenido sin validar');
  return ruta;
}

test('los parciales no se sirven con ningún valor de PORTADAS_DIR', async (t) => {
  // La publicada contiene a la temporal, es la temporal, es la de subidas o está aparte
  const casos = [base, path.join(base, 'encuestas-subidas'), path.join(base, 'portadas'), os.tmpdir() + path.sep];
  for (const dir of casos) {
    const { app, db } = cargarApp({ PORTADAS_DIR: dir });
    const subidas = require('../src/utils/subidas');
    const server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    t.after(async () => { server.close(); await db.destroy(); });
    const url = `http://127.0.0.1:${server.address().port}/api/portadas/`;

    const id = await subidas.iniciar(1, 100);
    const { ruta } = await subidas.buscar(1, id);
    const viejo = await crear(path.join(dir, 'encuestas-subidas', `1-${HEX}-100.part`));
    for (const archivo of [ruta, viejo, await crear(`${viejo}.proc`)]) {
      const relativa = path.relative(dir, archivo);
      if (relativa.startsWith('..')) continue;
      for (const pedido of [relativa, relativa.replace(/\./g, '%2E')]) {
        assert.equal((await fetch(url + pedido)).status, 404, `${dir}: ${pedido}`);
      }
    }
    await crear(path.join(dir, `${HEX}-mini.jpg`));
    assert.equal((await fetch(`${url}${HEX}-mini.jpg`)).status, 200, 'las portadas se siguen sirviendo');
  }
});

test('limpieza: borra por inactividad, también en la ubicación vieja', async () => {
  const publicada = path.join(base, 'limpieza');
  process.env.PORTADAS_DIR = publicada;
  const subidas = require('../src/utils/subidas');
  const vencida = subidas.VENCE_MS + 60000;

  const [abandonada, activa] = await Promise.all([1, 2].map(async (encuesta) => {
    const { ruta } = await subidas.buscar(encuesta, await subidas.iniciar(encuesta, 100));
    await envejecer(ruta, vencida);
    return ruta;
  }));
  await subidas.escribir(activa, Buffer.from('x'), 0); // un fragmento renueva el plazo
  const vieja = await crear(path.join(publicada, 'encuestas-subidas', `1-${HEX}-100.part`));
  const tomada = await crear(path.join(subidas.directorio(), `1-${HEX}-100.part.proc`));
  const ajeno = await crear(path.join(subidas.directorio(), 'otro.txt'));
  for (const ruta of [vieja, tomada, ajeno]) await envejecer(ruta, vencida);

  await subidas.limpiar();
  assert.deepEqual(await Promise.all([abandonada, activa, vieja, tomada, ajeno].map(existe)),
    [false, true, false, false, true]);
});

test('limpieza programada: corre al arrancar y luego sola, sin retener el proceso', async (t) => {
  const subidas = require('../src/utils/subidas');
  const vencido = async () => {
    const ruta = await crear(path.join(subidas.directorio(), `3-${HEX}-100.part`));
    await envejecer(ruta, subidas.VENCE_MS + 60000);
    return ruta;
  };
  const borrado = async (ruta) => {
    for (let i = 0; i < 100 && await existe(ruta); i++) await new Promise((r) => setTimeout(r, 20));
    return !(await existe(ruta));
  };
  const alArrancar = await vencido();
  const temporizador = subidas.programarLimpieza(50);
  t.after(() => clearInterval(temporizador));
  assert.equal(temporizador.hasRef(), false);
  assert.ok(await borrado(alArrancar));
  // El temporizador no retiene el proceso: la espera de borrado() lo mantiene vivo
  assert.ok(await borrado(await vencido()));
});
