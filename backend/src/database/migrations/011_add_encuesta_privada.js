// Encuestas privadas: fuera del listado público; resultados solo para quien votó y quien la creó.
exports.up = async function(knex) {
  if (!(await knex.schema.hasColumn('encuesta', 'privada'))) {
    await knex.schema.alterTable('encuesta', (table) => table.boolean('privada').notNullable().defaultTo(false));
  }
};

// ADVERTENCIA: las encuestas privadas pasan a ser públicas.
exports.down = async function(knex) {
  if (await knex.schema.hasColumn('encuesta', 'privada')) {
    await knex.schema.alterTable('encuesta', (table) => table.dropColumn('privada'));
  }
};
