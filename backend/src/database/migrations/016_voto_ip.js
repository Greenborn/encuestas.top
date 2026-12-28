// IP de cada voto: uso interno para limitar abusos. No se publica ni se entrega al creador.
// Los votos anteriores quedan en NULL.
exports.up = async function(knex) {
  if (!(await knex.schema.hasColumn('voto_encuesta', 'ip'))) {
    await knex.schema.alterTable('voto_encuesta', (table) => table.string('ip', 45).nullable());
  }
};

// ADVERTENCIA: se pierden las IP registradas.
exports.down = async function(knex) {
  if (await knex.schema.hasColumn('voto_encuesta', 'ip')) {
    await knex.schema.alterTable('voto_encuesta', (table) => table.dropColumn('ip'));
  }
};
