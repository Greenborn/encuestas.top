// Respuestas a comentarios. Idempotente: el DDL de MariaDB no es transaccional y debe poder reintentarse.
exports.up = async function(knex) {
  // Sin clave foránea sobre id_padre: los comentarios no se borran (salvo en cascada con su encuesta)
  // y las cascadas autorreferenciadas de MariaDB tienen un tope de profundidad.
  if (!(await knex.schema.hasColumn('comentario', 'id_padre'))) {
    await knex.schema.alterTable('comentario', (t) => t.integer('id_padre').unsigned().nullable());
  }
  if (!(await knex.schema.hasColumn('comentario', 'nivel'))) {
    await knex.schema.alterTable('comentario', (t) => t.integer('nivel').unsigned().notNullable().defaultTo(1));
  }
};

// ADVERTENCIA: se pierde la estructura de los hilos. En producción no revertir.
exports.down = async function(knex) {
  for (const c of ['id_padre', 'nivel']) {
    if (await knex.schema.hasColumn('comentario', c)) await knex.schema.alterTable('comentario', (t) => t.dropColumn(c));
  }
};
