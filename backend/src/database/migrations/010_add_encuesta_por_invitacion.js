// Encuestas por invitación: modo 'invitacion' y un código por voto.
exports.up = async function(knex) {
  await knex.raw("ALTER TABLE encuesta MODIFY modo ENUM('google','anonima','invitacion') NOT NULL DEFAULT 'google'");
  if (!(await knex.schema.hasColumn('encuesta', 'requiere_google'))) {
    await knex.schema.alterTable('encuesta', (table) => table.boolean('requiere_google').notNullable().defaultTo(false));
  }
  if (!(await knex.schema.hasTable('invitacion'))) {
    await knex.schema.createTable('invitacion', function(table) {
      table.increments('id').primary();
      table.integer('id_encuesta').unsigned().notNullable();
      table.integer('numero').unsigned().notNullable();
      table.string('codigo', 32).notNullable().unique();
      // Cuenta Google que la usó (solo si la encuesta la exige): una cuenta, un voto
      table.string('usado_por', 255).nullable();
      table.unique(['id_encuesta', 'usado_por']);
      table.foreign('id_encuesta').references('id_encuesta').inTable('encuesta').onDelete('CASCADE');
      table.unique(['id_encuesta', 'numero']);
    });
  }
};

// ADVERTENCIA: borra las encuestas por invitación (junto con sus votos).
exports.down = async function(knex) {
  await knex('encuesta').where('modo', 'invitacion').del();
  await knex.schema.dropTableIfExists('invitacion');
  if (await knex.schema.hasColumn('encuesta', 'requiere_google')) {
    await knex.schema.alterTable('encuesta', (table) => table.dropColumn('requiere_google'));
  }
  await knex.raw("ALTER TABLE encuesta MODIFY modo ENUM('google','anonima') NOT NULL DEFAULT 'google'");
};
