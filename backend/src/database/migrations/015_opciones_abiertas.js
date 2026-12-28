// Opciones aportadas por usuarios registrados en encuestas ajenas.
// Cada paso comprueba si ya existe: el DDL de MariaDB no es transaccional y debe poder reintentarse.
exports.up = async function(knex) {
  // Desactivado por defecto: nadie suma opciones a una encuesta sin que su creador lo decida
  if (!(await knex.schema.hasColumn('encuesta', 'opciones_abiertas'))) {
    await knex.schema.alterTable('encuesta', (t) => t.boolean('opciones_abiertas').notNullable().defaultTo(false));
  }
  // Las propuestas viven aparte y solo pasan a opcion_encuesta al aprobarse: mientras tanto no se
  // muestran, no se votan ni cuentan en ningún resultado. Una por cuenta y encuesta.
  if (!(await knex.schema.hasTable('opcion_propuesta'))) {
    await knex.schema.createTable('opcion_propuesta', (t) => {
      t.increments('id').primary();
      t.integer('id_encuesta').unsigned().notNullable();
      t.string('id_usuario', 255).notNullable();
      t.string('texto_opcion', 255).notNullable();
      t.enu('estado', ['pendiente', 'aprobada', 'rechazada']).notNullable().defaultTo('pendiente');
      t.datetime('fecha_creacion').notNullable().defaultTo(knex.fn.now());
      t.datetime('fecha_resolucion').nullable();
      t.foreign('id_encuesta').references('id_encuesta').inTable('encuesta').onDelete('CASCADE');
      t.unique(['id_encuesta', 'id_usuario']);
      t.index(['id_encuesta', 'estado']);
    });
  }
};

exports.down = async function(knex) {
  await knex.schema.dropTableIfExists('opcion_propuesta');
  if (await knex.schema.hasColumn('encuesta', 'opciones_abiertas')) {
    await knex.schema.alterTable('encuesta', (t) => t.dropColumn('opciones_abiertas'));
  }
};
