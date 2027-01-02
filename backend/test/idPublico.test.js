const test = require('node:test');
const assert = require('node:assert');
const { conIdPublico, buscarPorIdPublico, generarCodigoEncuesta } = require('../src/auth/idPublico');

const codigo = generarCodigoEncuesta();
const filas = [{ id_encuesta: 1, codigo: null }, { id_encuesta: 2, codigo }];
const db = () => ({ select: () => ({ where: (w) => ({
  first: async () => filas.find((f) => Object.entries(w).every(([k, v]) => String(f[k]) === String(v)))
}) }) });

test('por número solo responden las encuestas sin código', async () => {
  assert.equal((await buscarPorIdPublico(db, '1')).id_encuesta, 1);
  assert.equal(await buscarPorIdPublico(db, '2'), null);
  assert.equal((await buscarPorIdPublico(db, codigo)).id_encuesta, 2);
  assert.equal(await buscarPorIdPublico(db, 'a'.repeat(32)), null);
  assert.equal(await buscarPorIdPublico(db, '1abc'), null);
});

test('las respuestas llevan el código en lugar del número', () => {
  assert.deepEqual(conIdPublico({ id_encuesta: 2, codigo }), { id_encuesta: codigo });
  assert.deepEqual(conIdPublico({ id_encuesta: 1, codigo: null }), { id_encuesta: 1 });
});
