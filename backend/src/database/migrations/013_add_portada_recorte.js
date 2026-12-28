// Encuadre de la portada: JSON {x,y,ancho,alto} en proporciones (0 a 1) de la imagen. Se aplica por CSS.
exports.up = async function(knex) {
  if (!(await knex.schema.hasColumn('encuesta', 'portada_recorte'))) {
    await knex.schema.alterTable('encuesta', (table) => table.string('portada_recorte', 120).nullable());
  }
};

exports.down = async function(knex) {
  if (await knex.schema.hasColumn('encuesta', 'portada_recorte')) {
    await knex.schema.alterTable('encuesta', (table) => table.dropColumn('portada_recorte'));
  }
};
