import knex from '../db/knex.js';

// Con código, una encuesta no se abre por su número
export async function getEncuestaById(id) {
  const porCodigo = /^[0-9a-f]{32}$/.test(id);
  const encuesta = await knex('encuesta')
    .where(porCodigo ? { codigo: id } : { id_encuesta: id })
    .first();
  if (!porCodigo && encuesta?.codigo) return undefined;
  return encuesta;
}
