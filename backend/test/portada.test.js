'use strict';
// Portadas: redimensionado y archivos parciales. No necesita base de datos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');

test('portadas: subida por fragmentos, variantes y borrado', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'portadas-'));
  process.env.PORTADAS_DIR = dir;
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const subidas = require('../src/utils/subidas');
  const { guardarPortada, borrarPortada, ImagenInvalida } = require('../src/utils/portadas');

  const original = await sharp({ create: { width: 3000, height: 3000, channels: 4, background: '#ff000080' } }).png().toBuffer();
  const id = await subidas.iniciar(5, original.length);
  assert.equal(await subidas.buscar(6, id), null, 'la subida es de otra encuesta');
  const mitad = Math.floor(original.length / 2);
  let s = await subidas.buscar(5, id);
  await subidas.escribir(s.ruta, original.subarray(0, mitad), 0);
  await subidas.escribir(s.ruta, original.subarray(0, mitad), 0); // repetido
  s = await subidas.buscar(5, id);
  assert.equal(s.recibido, mitad);
  await subidas.escribir(s.ruta, original.subarray(mitad), mitad);
  const completo = await subidas.tomar(s.ruta);
  assert.ok(completo.equals(original));
  assert.equal(await subidas.tomar(s.ruta), null);

  const nombre = await guardarPortada(completo);
  const esperado = { full: [1080, 1080], og: [630, 630], card: [360, 360], mini: [180, 180] };
  for (const [variante, [ancho, alto]] of Object.entries(esperado)) {
    const m = await sharp(await fs.readFile(path.join(dir, `${nombre}-${variante}.jpg`))).metadata();
    assert.deepEqual([m.format, m.width, m.height], ['jpeg', ancho, alto], variante);
  }
  await borrarPortada(nombre);
  assert.deepEqual((await fs.readdir(dir)).filter((n) => n.endsWith('.jpg')), []);

  await assert.rejects(guardarPortada(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')), ImagenInvalida);
  await assert.rejects(guardarPortada(Buffer.from('no es una imagen')), ImagenInvalida);
});
