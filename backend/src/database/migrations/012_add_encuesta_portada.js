// Imagen de portada: nombre base de los archivos en PORTADAS_DIR (ver utils/portadas.js).
exports.up = async function(knex) {
  if (!(await knex.schema.hasColumn('encuesta', 'portada'))) {
    await knex.schema.alterTable('encuesta', (table) => table.string('portada', 32).nullable());
  }
};

// ADVERTENCIA: se pierde la relación con las imágenes; los archivos quedan en disco.
exports.down = async function(knex) {
  if (await knex.schema.hasColumn('encuesta', 'portada')) {
    await knex.schema.alterTable('encuesta', (table) => table.dropColumn('portada'));
  }
};
