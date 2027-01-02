// Apodo elegido por cada cuenta: es el único nombre que se muestra a otras personas.
// Arranca en NULL (no se completa con datos de la cuenta). La intercalación hace que el índice
// único no distinga mayúsculas ni tildes.
exports.up = async function(knex) {
  if (!(await knex.schema.hasColumn('usuario', 'apodo'))) {
    await knex.raw(`ALTER TABLE usuario
      ADD COLUMN apodo VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
      ADD UNIQUE KEY usuario_apodo_unique (apodo)`);
  }
};

// ADVERTENCIA: se pierden los apodos.
exports.down = async function(knex) {
  if (await knex.schema.hasColumn('usuario', 'apodo')) {
    await knex.schema.alterTable('usuario', (t) => t.dropColumn('apodo'));
  }
};
