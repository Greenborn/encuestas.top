// Identificador público de una encuesta: el código aleatorio si tiene, si no el número
const crypto = require('crypto');

const CODIGO_RE = /^[0-9a-f]{32}$/;
const NUMERO_RE = /^[1-9]\d{0,9}$/;

const generarCodigoEncuesta = () => crypto.randomBytes(16).toString('hex');

// Para las respuestas: id_encuesta lleva el identificador público, que el front usa tal cual
function conIdPublico(encuesta) {
  if (!encuesta) return encuesta;
  const { codigo, ...resto } = encuesta;
  return codigo ? { ...resto, id_encuesta: codigo } : resto;
}

/**
 * Traduce el :id de la URL a la fila {id_encuesta, retirada}. Una encuesta con código no responde
 * por su número: si no, se podría recorrer. `db` es la conexión de knex.
 */
async function buscarPorIdPublico(db, valor) {
  const porCodigo = CODIGO_RE.test(valor);
  if (!porCodigo && !NUMERO_RE.test(valor)) return null;
  const fila = await db('encuesta').select('id_encuesta', 'codigo', 'retirada')
    .where(porCodigo ? { codigo: valor } : { id_encuesta: valor }).first();
  if (porCodigo) return fila || null;
  if (fila?.codigo) return null;
  // Número sin encuesta: cada controlador responde como siempre
  return fila || { id_encuesta: valor };
}

module.exports = { generarCodigoEncuesta, conIdPublico, buscarPorIdPublico };
