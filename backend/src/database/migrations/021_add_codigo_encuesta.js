// Código aleatorio para el enlace de las encuestas privadas y por invitación.
// Las ya creadas quedan sin código a propósito: sus enlaces por número siguen funcionando.
exports.up = async function(knex) {
  if (!(await knex.schema.hasColumn('encuesta', 'codigo'))) {
    await knex.schema.alterTable('encuesta', (table) => table.string('codigo', 32).nullable().unique());
  }
};

// ADVERTENCIA: los enlaces con código dejan de funcionar y esas encuestas vuelven a verse por número.
exports.down = async function(knex) {
  if (await knex.schema.hasColumn('encuesta', 'codigo')) {
    await knex.schema.alterTable('encuesta', (table) => table.dropColumn('codigo'));
  }
};
